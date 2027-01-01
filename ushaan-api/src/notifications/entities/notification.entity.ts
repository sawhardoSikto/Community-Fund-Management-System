import {
  Index,
  Entity,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

@Entity()
@Index(['userId', 'createdAt'])
export class Notification {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  userId: number;

  @Index('IDX_notification_election', { where: '"electionId" IS NOT NULL' })
  @Column({ type: 'int', nullable: true, select: false })
  electionId: number | null;

  @Column()
  message: string;

  @Column({
    default: false,
  })
  isRead: boolean;

  @CreateDateColumn()
  createdAt: Date;
}

// Monthly jobs need to know what was delivered even after an inbox is cleared.
@Entity()
export class NotificationDelivery {
  @PrimaryColumn()
  userId: number;

  @PrimaryColumn()
  eventKey: string;
}
