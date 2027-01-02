import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { DataSource, EntityManager, In, QueryFailedError } from 'typeorm';
import type { SessionUser } from '../auth/authenticated-request';
import { Notification } from '../notifications/entities/notification.entity';
import { FUND_ROLES, SUPER_ADMIN, User } from '../users/entities/user.entity';
import type { ElectionDto, OpenElectionDto, VoteDto } from './dto/election.dto';
import {
  Election,
  ElectionPosition,
  ElectionVoter,
} from './entities/election.entity';
import type { Candidate, Position } from './entities/election.entity';

const legacyOpeningMessageSuffix =
  '” নির্বাচন শুরু হয়েছে। ভোট দিতে নির্বাচন মেনুতে যান।';

function phase(election: Election, now: Date) {
  if (!election.openedAt) return 'draft';
  return election.endsAt && election.endsAt <= now ? 'closed' : 'open';
}

function results(election: Election) {
  return election.positions.map(({ name, candidates }, index) => {
    const counts = election.tallies[index];
    const highest = Math.max(...counts);
    const leaders = candidates.filter(
      (_, i) => highest > 0 && counts[i] === highest,
    );
    return {
      name,
      candidates: candidates.map((candidate, i) => ({
        ...candidate,
        votes: counts[i],
      })),
      abstentions: election.turnout - counts.reduce((sum, n) => sum + n, 0),
      winnerIds: leaders.map((candidate) => candidate.id),
    };
  });
}

function positionFields(raw: string) {
  const name = raw.trim().replace(/\s+/g, ' ');
  return { name, normalizedName: name.normalize().toLowerCase() };
}

function ballot(
  positions: ElectionDto['positions'],
  members: Candidate[],
  configured?: Map<string, string>,
): Position[] {
  const eligible = new Map(members.map((member) => [member.id, member]));
  const names = new Set<string>();
  return positions.map(({ name, candidateIds }) => {
    const { name: label, normalizedName: key } = positionFields(name);
    if (configured && !configured.has(key))
      throw new BadRequestException('ভোট সেটিংসে থাকা পদবি বাছাই করুন।');
    if (names.has(key))
      throw new BadRequestException('একই পদ একাধিকবার দেওয়া যাবে না।');
    names.add(key);
    return {
      name: configured?.get(key) ?? label,
      candidates: candidateIds.map((id) => {
        const member = eligible.get(id);
        if (!member)
          throw new BadRequestException(
            'প্রার্থী হিসেবে শুধু সক্রিয় ও অনুমোদিত সদস্যদের বাছাই করুন।',
          );
        return { id, name: member.name, photoUrl: member.photoUrl };
      }),
    };
  });
}

@Injectable()
export class ElectionsService implements OnModuleInit {
  constructor(private readonly db: DataSource) {}

  async onModuleInit() {
    // Import old free-text labels once, without rewriting ballots or results.
    if (!(await this.db.getRepository(ElectionPosition).exists())) {
      const labels: { name: string }[] = await this.db.query(
        `SELECT DISTINCT p->>'name' AS name
         FROM election e, jsonb_array_elements(e.positions) p
         WHERE p->>'name' IS NOT NULL ORDER BY name`,
      );
      if (labels.length) {
        await this.db
          .createQueryBuilder()
          .insert()
          .into(ElectionPosition)
          .values(labels.map(({ name }) => positionFields(name)))
          .orIgnore()
          .execute();
      }
    }

    // Old alerts used the transaction start time. openedAt was recorded
    // slightly later, truncated to milliseconds. Use disjoint time windows
    // for repeated titles and skip ambiguous copies for the same voter.
    await this.db.query(
      `WITH openings AS (
         SELECT id, '“' || title || $1 AS message, "openedAt",
           lag("openedAt") OVER (PARTITION BY title ORDER BY "openedAt", id) AS previous
         FROM election WHERE "openedAt" IS NOT NULL
       ), matches AS (
         SELECT o.id, min(n.id) AS alert
         FROM openings o
         JOIN notification n ON n.message = o.message
         JOIN election_voter v ON v."electionId" = o.id AND v."userId" = n."userId"
         WHERE n."electionId" IS NULL
           AND n."createdAt" >= greatest(o.previous + interval '1 millisecond',
                                         o."openedAt" - interval '1 minute')
           AND n."createdAt" < o."openedAt" + interval '1 millisecond'
         GROUP BY o.id, n."userId" HAVING count(*) = 1
       )
       UPDATE notification n SET "electionId" = m.id
       FROM matches m WHERE n.id = m.alert AND n."electionId" IS NULL`,
      [legacyOpeningMessageSuffix],
    );
  }

  positions() {
    return this.db.manager.find(ElectionPosition, { order: { id: 'ASC' } });
  }

  async createPosition(raw: string) {
    const fields = positionFields(raw);
    try {
      const { id, name } = await this.db.manager.save(ElectionPosition, fields);
      return { id, name };
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        'code' in error &&
        error.code === '23505'
      )
        throw new ConflictException('এই পদবি আগেই যোগ করা হয়েছে।');
      throw error;
    }
  }

  candidates(manager = this.db.manager) {
    return manager.find(User, {
      where: { role: In(FUND_ROLES), isApproved: true, isSuspended: false },
      select: { id: true, name: true, photoUrl: true, role: true },
      order: { name: 'ASC', id: 'ASC' },
    });
  }

  // Live headers need participation totals, never the ballot or candidate counts.
  active(user: SessionUser) {
    return this.db
      .createQueryBuilder(Election, 'e')
      .leftJoin(
        ElectionVoter,
        'v',
        'v.electionId = e.id AND v.userId = :viewer',
        { viewer: user.id },
      )
      .select('e.id', 'id')
      .addSelect('e.title', 'title')
      .addSelect('e.openedAt', 'openedAt')
      .addSelect('e.endsAt', 'endsAt')
      .addSelect('e.electorate', 'electorate')
      .addSelect('e.turnout', 'turnout')
      .addSelect('jsonb_array_length(e.positions)', 'positionCount')
      .addSelect('v.userId IS NOT NULL', 'eligible')
      .addSelect('COALESCE(v.hasVoted, false)', 'hasVoted')
      .where('e.openedAt IS NOT NULL')
      .andWhere('(e.endsAt IS NULL OR e.endsAt > statement_timestamp())')
      .orderBy('e.id', 'DESC')
      .getRawMany<
        Pick<
          Election,
          'id' | 'title' | 'openedAt' | 'endsAt' | 'electorate' | 'turnout'
        > & {
          positionCount: number;
          eligible: boolean;
          hasVoted: boolean;
        }
      >();
  }

  async list(user: SessionUser) {
    const query = this.db
      .createQueryBuilder(Election, 'e')
      .leftJoinAndMapOne(
        'e.viewer',
        ElectionVoter,
        'v',
        'v.electionId = e.id AND v.userId = :viewer',
        { viewer: user.id },
      )
      .addSelect('e.tallies')
      .orderBy('e.id', 'DESC');
    if (user.role === SUPER_ADMIN) {
      query.addSelect(
        'EXISTS (SELECT 1 FROM notification n WHERE n."electionId" = e.id)',
        'hasNotifications',
      );
    } else {
      query.where('e.openedAt IS NOT NULL');
    }

    // Wait for a ballot admitted just before the deadline to commit before
    // publishing the final count. All API instances use the database clock.
    const { entities: elections, raw } = await query
      .addSelect('statement_timestamp()', 'asOf')
      .useTransaction(true)
      .setLock('pessimistic_read', undefined, ['e'])
      .getRawAndEntities<{ asOf: Date; hasNotifications?: boolean }>();
    return elections.map((election, index) => {
      const { id, title, openedAt, endsAt, electorate, turnout, viewer } =
        election;
      const status = phase(election, raw[0].asOf);
      return {
        id,
        title,
        status,
        openedAt,
        endsAt,
        electorate,
        turnout,
        eligible: !!viewer,
        hasVoted: viewer?.hasVoted ?? false,
        hasNotifications: raw[index].hasNotifications,
        positions: status === 'closed' ? results(election) : election.positions,
      };
    });
  }

  // Serialize all changes to the same election, including closing vs. voting.
  // Check the time only after acquiring the lock, even for queued submissions.
  private change<T>(
    id: number,
    expected: 'draft' | 'open' | 'closed' | 'inactive',
    operation: (
      manager: EntityManager,
      election: Election,
      now: Date,
    ) => Promise<T>,
  ) {
    return this.db.transaction(async (manager) => {
      const election = await manager
        .createQueryBuilder(Election, 'e')
        .addSelect('e.tallies')
        .where('e.id = :id', { id })
        .setLock('pessimistic_write')
        .getOne();
      if (!election) throw new NotFoundException('নির্বাচন পাওয়া যায়নি।');
      const [{ now }] = await manager.query<{ now: Date }[]>(
        'SELECT clock_timestamp() AS now',
      );
      const status = phase(election, now);
      if (expected === 'inactive' ? status === 'open' : status !== expected) {
        throw new ConflictException(
          {
            draft: 'ভোট শুরু হলে খসড়া পরিবর্তন করা যায় না।',
            open: 'এই নির্বাচনে এখন ভোট গ্রহণ চলছে না।',
            closed: 'ভোট শেষ হলে এই কাজটি করতে পারবেন।',
            inactive: 'ভোট চলাকালে নির্বাচন মুছে ফেলা যায় না।',
          }[expected],
        );
      }
      return operation(manager, election, now);
    });
  }

  async saveDraft(dto: ElectionDto, id?: number) {
    const [candidates, positions] = await Promise.all([
      this.candidates(),
      this.positions(),
    ]);
    const configured = new Map(
      positions.map(({ name }) => [positionFields(name).normalizedName, name]),
    );
    const data = {
      title: dto.title.trim(),
      positions: ballot(dto.positions, candidates, configured),
    };
    if (id === undefined) {
      const created = await this.db.getRepository(Election).save(data);
      return { id: created.id };
    }
    return this.change(id, 'draft', async (manager) => {
      await manager.update(Election, id, data);
      return { id };
    });
  }

  removeNotifications(id: number) {
    return this.change(id, 'closed', async (manager) => {
      await manager.delete(Notification, { electionId: id });
      return { id };
    });
  }

  remove(id: number, status?: string) {
    // A confirmation for a draft in a stale tab must not erase published results.
    if (status !== undefined && status !== 'draft' && status !== 'closed')
      throw new BadRequestException('নির্বাচনের অবস্থা সঠিক নয়।');
    return this.change(id, status ?? 'inactive', async (manager) => {
      await manager.delete(Notification, { electionId: id });
      await manager.delete(ElectionVoter, { electionId: id });
      await manager.delete(Election, id);
      return { id };
    });
  }

  open(id: number, dto: OpenElectionDto) {
    return this.change(id, 'draft', async (manager, election, now) => {
      const endsAt = dto.endsAt ? new Date(dto.endsAt) : null;
      if (endsAt && !(endsAt > now))
        throw new BadRequestException('ভোট শেষের সময় ভবিষ্যতের হতে হবে।');
      const members = await this.candidates(manager);
      // Recheck eligibility and freeze names and photos at opening.
      const positions = ballot(
        election.positions.map(({ name, candidates }) => ({
          name,
          candidateIds: candidates.map((candidate) => candidate.id),
        })),
        members,
      );
      await manager.update(Election, id, {
        openedAt: now,
        endsAt,
        positions,
        electorate: members.length,
        tallies: positions.map(({ candidates }) => candidates.map(() => 0)),
      });
      await manager.insert(
        ElectionVoter,
        members.map(({ id: userId }) => ({ electionId: id, userId })),
      );
      const message = `“${election.title}” নির্বাচন শুরু হয়েছে। নির্বাচন পেজে গোপনে ভোট দিন ও লাইভ ভোটের হার দেখুন।`;
      await manager.insert(
        Notification,
        members.map(({ id: userId }) => ({ userId, message, electionId: id })),
      );
      return { id };
    });
  }

  close(id: number) {
    return this.change(id, 'open', async (manager, _, now) => {
      await manager.update(Election, id, { endsAt: now });
      return { id };
    });
  }

  vote(id: number, dto: VoteDto, user: SessionUser) {
    if (!FUND_ROLES.includes(user.role))
      throw new ForbiddenException('শুধু তহবিলের সদস্যরা ভোট দিতে পারবেন।');
    return this.change(id, 'open', async (manager, election) => {
      const voter = await manager.findOneBy(ElectionVoter, {
        electionId: id,
        userId: user.id,
      });
      if (!voter)
        throw new ForbiddenException(
          'এই নির্বাচনের ভোটার তালিকায় আপনার নাম নেই।',
        );
      if (voter.hasVoted)
        throw new ConflictException('আপনার ভোট আগেই জমা হয়েছে।');

      const choices = new Map(
        dto.choices.map((item) => [item.position, item.candidateId]),
      );
      if (
        choices.size !== election.positions.length ||
        choices.size !== dto.choices.length
      ) {
        throw new BadRequestException(
          'প্রতি পদের জন্য একবার করে সিদ্ধান্ত দিন।',
        );
      }
      election.positions.forEach(({ name, candidates }, index) => {
        const candidateId = choices.get(name);
        if (candidateId === null) return;
        const selected = candidates.findIndex(
          (candidate) => candidate.id === candidateId,
        );
        if (selected < 0)
          throw new BadRequestException('সঠিক পদ ও প্রার্থী বাছাই করুন।');
        election.tallies[index][selected]++;
      });

      // Persist only aggregate counters and a separate, untimed participation flag.
      await manager.update(Election, id, {
        turnout: election.turnout + 1,
        tallies: election.tallies,
      });
      await manager.update(
        ElectionVoter,
        { electionId: id, userId: user.id },
        { hasVoted: true },
      );
      return { hasVoted: true };
    });
  }
}
