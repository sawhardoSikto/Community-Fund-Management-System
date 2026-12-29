import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

export const FUND_ROLES = [
  'admin',
  'general_secretary',
  'accountant',
  'member',
];
export const SUPER_ADMIN = 'super_admin';

@Entity()
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @Column({ unique: true })
  email: string;

  @Column({ select: false })
  password: string;

  @Column({ nullable: true })
  phone: string;

  @Column({
    type: 'enum',
    enum: [...FUND_ROLES, SUPER_ADMIN],
    default: 'member',
  })
  role: string;

  @Column({ type: 'int', default: 200 })
  monthlyAmount: number; // 200 বা 400

  @Column({ nullable: true, select: false })
  nid: string;

  // এখন
  @Column({ type: 'varchar', nullable: true })
  photoUrl: string | null;

  @Column({ default: false })
  isVerified: boolean; // OTP verify হলে true

  @Column({ default: false })
  isApproved: boolean; // Admin approve করলে true

  // Blocking sign-in must not remove the member from fund calculations.
  @Column({ default: false, select: false })
  isSuspended: boolean;

  @Column({ default: 0, select: false })
  sessionVersion: number;

  @Column({ select: false, nullable: true, type: 'varchar' })
  otp: string | null;

  @Column({ select: false, nullable: true, type: 'timestamp' })
  otpExpiry: Date | null;

  @CreateDateColumn()
  createdAt: Date;
}
