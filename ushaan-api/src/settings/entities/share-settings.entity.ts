import { Column, Entity, PrimaryColumn } from 'typeorm';

// Independent of the opening balance, which can be reset separately.
@Entity()
export class ShareSettings {
  @PrimaryColumn()
  id: number;

  @Column()
  sharePrice: number;
}
