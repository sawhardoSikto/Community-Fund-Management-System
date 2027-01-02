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

export interface BillItem {
  id: number;
  headId: number;
  name: string;
  amount: number;
  month: number;
  year: number;
}

export enum PaymentStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}
export enum PaymentMethod {
  BKASH = 'bkash',
  NAGAD = 'nagad',
  CASH = 'cash',
  CARD = 'card',
  OTHER = 'other',
}

@Entity()
@Index(['userId', 'year', 'month'])
@Index(['status', 'capturedInYear', 'capturedInMonth'])
@Index(['status', 'createdAt'])
export class Payment {
  @Column({ type: 'int', nullable: true })
  headId: number | null;

  @ManyToOne(() => AccountHead, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'headId' })
  head: AccountHead | null;

  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  userId!: number;

  @Column()
  month!: number; // 1-12

  @Column()
  year!: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  amount!: number;

  @Column({ nullable: true })
  bkashNumber!: string;

  @Column({
    type: 'enum',
    enum: PaymentStatus,
    default: PaymentStatus.PENDING,
  })
  status!: PaymentStatus;

  @Column({ nullable: true, type: 'int', select: false })
  approvedBy!: number | null; // accountant id

  @Column({ nullable: true })
  note!: string;

  @CreateDateColumn()
  createdAt!: Date;

  @Column({ type: 'date', nullable: true })
  paymentDate!: string | null; // The date when the payment was actually received

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user!: User;

  @Column({
    type: 'enum',
    enum: PaymentMethod,
    default: PaymentMethod.BKASH,
  })
  paymentMethod!: PaymentMethod; // ✅ নতুন

  @Column({ nullable: true })
  transactionNumber!: string; // ✅ bKash/Nagad number বা transaction ID

  @Column({ type: 'text', nullable: true })
  coveredMonths!: string | null; // JSON array of covered months [{month, year}, ...]

  @Column({ nullable: true, type: 'timestamp' })
  approvedAt!: Date | null;

  @Column({ type: 'int', nullable: true })
  capturedInMonth!: number | null;

  @Column({ type: 'int', nullable: true })
  capturedInYear!: number | null;

  @Column({ type: 'varchar', default: 'monthly' })
  type!: 'monthly' | 'fine' | 'income';

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  fineAmount: number | null;

  // Immutable allocation of a receipt across the selected income heads.
  @Column({ type: 'jsonb', nullable: true })
  billItems: BillItem[] | null;

  @Column({ type: 'text', nullable: true })
  fineIds!: string | null; // JSON array of fine IDs [1, 2, ...]
}
