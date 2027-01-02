import { Column, Entity, PrimaryGeneratedColumn, Unique } from 'typeorm';

export enum HeadType {
  INCOME = 'income',
  EXPENSE = 'expense',
}

@Entity()
@Unique(['type', 'normalizedName'])
export class AccountHead {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar' })
  type: HeadType;

  @Column()
  name: string;

  @Column({ default: false, select: false })
  archived: boolean;

  @Column({ select: false })
  normalizedName: string;
}
