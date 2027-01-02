import {
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { AccountHead } from '../../accounts/account-head.entity';
import { User } from '../../users/entities/user.entity';
import { Payment } from '../../payments/entities/payment.entity';

export enum FineStatus {
  PENDING = 'pending',
  PAID = 'paid',
}

@Entity()
@Index(['userId', 'status'])
export class Fine {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  userId: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  amount: number;

  @Column()
  reason: string;

  // The original fine ledger also holds one-off income bills. Older
  // penalties have no head or billing period and retain their original IDs.
  @Column({ type: 'int', nullable: true })
  headId: number | null;

  @ManyToOne(() => AccountHead, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'headId' })
  head: AccountHead | null;

  @Column({ type: 'date', nullable: true })
  billDate: string | null;

  @Column({ type: 'int', nullable: true })
  month: number | null;

  @Column({ type: 'int', nullable: true })
  year: number | null;

  @Column({
    type: 'enum',
    enum: FineStatus,
    default: FineStatus.PENDING,
  })
  status: FineStatus;

  @Column({ nullable: true, type: 'int' })
  paymentId: number | null;

  @Column({ nullable: true, type: 'timestamp' })
  paidAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @ManyToOne(() => Payment, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'paymentId' })
  payment: Payment | null;
}
