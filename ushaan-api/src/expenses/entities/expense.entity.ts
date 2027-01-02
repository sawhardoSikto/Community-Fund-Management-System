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

export enum ExpenseCategory {
  FOOD = 'food',
  TRANSPORT = 'transport',
  MEETING = 'meeting',
  UTILITY = 'utility',
  OTHER = 'other',
}

@Entity()
@Index(['capturedInYear', 'capturedInMonth'])
export class Expense {
  @Column({ type: 'int', nullable: true })
  headId: number | null;

  @ManyToOne(() => AccountHead, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'headId' })
  head: AccountHead | null;

  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  title: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  amount: number;

  @Column({
    type: 'enum',
    enum: ExpenseCategory,
    default: ExpenseCategory.OTHER,
  })
  category: ExpenseCategory;

  @Column({ nullable: true })
  description: string;

  @Column({ type: 'date' })
  date: Date;

  @Column({ type: 'int', nullable: true })
  capturedInMonth: number | null;

  @Column({ type: 'int', nullable: true })
  capturedInYear: number | null;

  @Column({ select: false })
  addedBy: number;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'addedBy' })
  user: User;
}
