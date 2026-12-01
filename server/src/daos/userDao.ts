import { db, transaction } from '../db.ts';

export type Address = {
  street: string;
  city: string;
  province: string;
  country: string;
  zip: string;
  phone: string | null;
};

export type Card = { name: string; number: string; expiry: string };

export type UserRow = {
  id: number;
  email: string;
  password_hash: string;
  first_name: string;
  last_name: string;
  role: 'customer' | 'admin';
  address_id: number | null;
  card_name: string | null;
  card_number: string | null;
  card_expiry: string | null;
};

export type NewUser = {
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  address: Address;
  card: Card | null;
};

/** All SQL touching users/address lives here. */
export const userDao = {
  findByEmail(email: string): UserRow | undefined {
    return db.prepare('SELECT * FROM users WHERE email = ?').get(email) as UserRow | undefined;
  },

  findById(id: number): UserRow | undefined {
    return db.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow | undefined;
  },

  findAddress(id: number): Address | undefined {
    return db.prepare('SELECT street, city, province, country, zip, phone FROM address WHERE id = ?').get(id) as
      | Address
      | undefined;
  },

  /** Inserts the address and the user together; returns the new user id. */
  create(u: NewUser): number {
    return transaction(() => {
      const a = u.address;
      const addressId = db
        .prepare('INSERT INTO address (street, city, province, country, zip, phone) VALUES (?, ?, ?, ?, ?, ?)')
        .run(a.street, a.city, a.province, a.country, a.zip, a.phone).lastInsertRowid;
      return Number(
        db
          .prepare(
            `INSERT INTO users (email, password_hash, first_name, last_name, address_id, card_name, card_number, card_expiry)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(u.email, u.passwordHash, u.firstName, u.lastName, addressId, u.card?.name ?? null, u.card?.number ?? null, u.card?.expiry ?? null)
          .lastInsertRowid,
      );
    });
  },

  /** Every account, for the admin customer list. */
  list(): UserRow[] {
    return db.prepare('SELECT * FROM users ORDER BY last_name, first_name, id').all() as UserRow[];
  },

  /** Changes only the fields given. The user's address row is edited in place (orders keep their own copy). */
  update(id: number, c: UserChanges): void {
    transaction(() => {
      if (c.firstName !== undefined) db.prepare('UPDATE users SET first_name = ? WHERE id = ?').run(c.firstName, id);
      if (c.lastName !== undefined) db.prepare('UPDATE users SET last_name = ? WHERE id = ?').run(c.lastName, id);
      if (c.card) {
        db.prepare('UPDATE users SET card_name = ?, card_number = ?, card_expiry = ? WHERE id = ?')
          .run(c.card.name, c.card.number, c.card.expiry, id);
      }
      if (c.address) {
        const a = c.address;
        const { address_id } = db.prepare('SELECT address_id FROM users WHERE id = ?').get(id) as { address_id: number | null };
        if (address_id) {
          db.prepare('UPDATE address SET street = ?, city = ?, province = ?, country = ?, zip = ?, phone = ? WHERE id = ?')
            .run(a.street, a.city, a.province, a.country, a.zip, a.phone, address_id);
        } else {
          const newId = db
            .prepare('INSERT INTO address (street, city, province, country, zip, phone) VALUES (?, ?, ?, ?, ?, ?)')
            .run(a.street, a.city, a.province, a.country, a.zip, a.phone).lastInsertRowid;
          db.prepare('UPDATE users SET address_id = ? WHERE id = ?').run(newId, id);
        }
      }
    });
  },
};

export type UserChanges = { firstName?: string; lastName?: string; address?: Address; card?: Card };
