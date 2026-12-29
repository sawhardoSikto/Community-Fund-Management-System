import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity()
export class AuditEntry {
  @PrimaryGeneratedColumn()
  id: number;

  // Preserve attribution even if the account is later deleted.
  @Column()
  actorId: number;

  @Column()
  role: string;

  @Column()
  action: string;

  @Column({ type: 'int', nullable: true })
  targetId: number | null;

  @CreateDateColumn()
  createdAt: Date;
}
