import { db, transaction } from '../db.ts';
import { inventoryDao } from './inventoryDao.ts';

export type ItemRow = {
  id: number;
  name: string;
  description: string;
  category: string;
  brand: string;
  model: string;
  genre: string;
  price_cents: number;
  quantity: number;
  image_url: string | null;
  trailer_url: string | null;
};

export type ItemFilter = {
  category?: string;
  brand?: string;
  model?: string;
  genre?: string;
  q?: string;
  sort: 'name' | 'price';
  dir: 'asc' | 'desc';
};

export type Facets = { categories: string[]; brands: string[]; models: string[]; genres: string[] };

// Column names can't be bound as SQL parameters, so sort keys map through this whitelist.
const SORT_COLUMNS = { name: 'name', price: 'price_cents' } as const;

/** All SQL touching the item table lives here. */
export const itemDao = {
  list(f: ItemFilter): ItemRow[] {
    const where: string[] = [];
    const params: string[] = [];
    for (const col of ['category', 'brand', 'model', 'genre'] as const) {
      if (f[col]) {
        where.push(`${col} = ?`);
        params.push(f[col]);
      }
    }
    if (f.q) {
      // Keyword search over the text fields, so "horror", "criterion" or "samurai" all match.
      // % and _ in the user's text are escaped so they match literally.
      const like = `%${f.q.replace(/[\\%_]/g, '\\$&')}%`;
      where.push(
        "(name LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\' OR category LIKE ? ESCAPE '\\' OR genre LIKE ? ESCAPE '\\' OR brand LIKE ? ESCAPE '\\')",
      );
      params.push(like, like, like, like, like);
    }
    const sql =
      'SELECT * FROM item' +
      (where.length ? ` WHERE ${where.join(' AND ')}` : '') +
      ` ORDER BY ${SORT_COLUMNS[f.sort]} ${f.dir === 'desc' ? 'DESC' : 'ASC'}, id ASC`;
    return db.prepare(sql).all(...params) as ItemRow[];
  },

  findById(id: number): ItemRow | undefined {
    return db.prepare('SELECT * FROM item WHERE id = ?').get(id) as ItemRow | undefined;
  },

  /** Distinct values for the filter dropdowns. */
  facets(): Facets {
    const distinct = (col: string) =>
      (db.prepare(`SELECT DISTINCT ${col} AS v FROM item ORDER BY v`).all() as { v: string }[]).map((r) => r.v);
    return {
      categories: distinct('category'),
      brands: distinct('brand'),
      models: distinct('model'),
      genres: distinct('genre'),
    };
  },

  /** Adds an item and logs its starting stock; returns the new id. */
  create(it: NewItem): number {
    return transaction(() => {
      const id = Number(
        db
          .prepare(
            `INSERT INTO item (name, description, category, brand, model, genre, price_cents, quantity, image_url, trailer_url)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(it.name, it.description, it.category, it.brand, it.model, it.genre, it.priceCents, it.quantity, it.imageUrl, it.trailerUrl)
          .lastInsertRowid,
      );
      if (it.quantity > 0) inventoryDao.add(id, it.quantity, 'New item');
      return id;
    });
  },

  /** Changes only the fields given. A quantity change is written to the inventory log with the reason. */
  update(id: number, c: Partial<NewItem>, reason: string): void {
    transaction(() => {
      const before = itemDao.findById(id)!;
      const cols: [keyof NewItem, string][] = [
        ['name', 'name'], ['description', 'description'], ['category', 'category'], ['brand', 'brand'],
        ['model', 'model'], ['genre', 'genre'], ['priceCents', 'price_cents'], ['quantity', 'quantity'],
        ['imageUrl', 'image_url'], ['trailerUrl', 'trailer_url'],
      ];
      for (const [key, col] of cols) {
        if (c[key] !== undefined) db.prepare(`UPDATE item SET ${col} = ? WHERE id = ?`).run(c[key], id);
      }
      if (c.quantity !== undefined && c.quantity !== before.quantity) {
        inventoryDao.add(id, c.quantity - before.quantity, reason);
      }
    });
  },

  /** Adds delta (negative to take) to the stock, never below 0. Returns false if there wasn't enough. Not logged: callers log. */
  changeStock(id: number, delta: number): boolean {
    return db.prepare('UPDATE item SET quantity = quantity + ? WHERE id = ? AND quantity + ? >= 0').run(delta, id, delta).changes > 0;
  },
};

/** Item fields as admins send them (camelCase, money in cents). */
export type NewItem = {
  name: string;
  description: string;
  category: string;
  brand: string;
  model: string;
  genre: string;
  priceCents: number;
  quantity: number;
  imageUrl: string | null;
  trailerUrl: string | null;
};
