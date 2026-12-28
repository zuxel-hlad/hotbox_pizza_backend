import { Role } from '@common/types/role.enum';
import { OrderEntity } from '@modules/order/order.entity';
import { PizzaEntity } from '@modules/pizza/pizza.entity';
import { hash } from 'bcrypt';
import { BeforeInsert, Column, Entity, JoinTable, ManyToMany, OneToMany, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'users' })
export class UserEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true })
  email: string;

  @Column({ unique: true })
  username: string;

  @Column({ default: '' })
  birthDate: string;

  @Column({ default: 150 })
  bonuses: number;

  @Column({ default: '' })
  image: string;

  @Column({ default: '' })
  phone: string;

  @Column({ select: false })
  password: string;

  @Column({ type: 'varchar', default: Role.CLIENT })
  role: Role.CLIENT;

  @Column({ default: 0 })
  tokenVersion: number;

  @BeforeInsert()
  async hashPassword() {
    this.password = await hash(this.password, 10);
  }

  @ManyToMany(() => PizzaEntity, (pizza) => pizza.favoritedBy, { onDelete: 'CASCADE' })
  @JoinTable({ name: 'favorite_pizza' })
  favoritePizza: PizzaEntity[];

  @OneToMany(() => OrderEntity, (order) => order.user)
  orders: OrderEntity[];
}
