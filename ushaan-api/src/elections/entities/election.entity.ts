import { Column, Entity, PrimaryColumn, PrimaryGeneratedColumn } from 'typeorm';
import type { User } from '../../users/entities/user.entity';

export type Candidate = Pick<User, 'id' | 'name' | 'photoUrl'>;
export type Position = { name: string; candidates: Candidate[] };

@Entity()
export class ElectionPosition {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @Column({ unique: true, select: false })
  normalizedName: string;
}

@Entity()
export class Election {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  title: string;

  // A fixed ballot keeps historical results independent of account changes.
  @Column({ type: 'jsonb' })
  positions: Position[];

  @Column({ type: 'timestamptz', nullable: true })
  openedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  endsAt: Date | null;

  @Column({ default: 0 })
  electorate: number;

  @Column({ default: 0 })
  turnout: number;

  // Counts in the same order as positions and their candidates, never ballots.
  @Column({ type: 'jsonb', select: false, default: [] })
  tallies: number[][];

  // Joined only for the authenticated viewer.
  viewer?: ElectionVoter;
}

@Entity()
export class ElectionVoter {
  @PrimaryColumn()
  electionId: number;

  @PrimaryColumn()
  userId: number;

  @Column({ default: false })
  hasVoted: boolean;
}
