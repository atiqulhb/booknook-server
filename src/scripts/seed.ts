import { ObjectId } from 'mongodb';
import { closeDatabase, connectToDatabase, getDb } from '../db/mongo.js';
import type { BookDocument } from '../services/books.js';

const DEMO_OWNER = {
  userId: 'booknook-seed-owner',
  name: 'BookNook Demo',
  email: 'demo@booknook.app',
} as const;

type SeedBook = {
  id: string;
  title: string;
  author: string;
  category: BookDocument['category'];
  isbn: string;
  description: string;
  totalCopies: number;
};

const seedBooks: SeedBook[] = [
  {
    id: '64b7f1a2c3d4e5f6a7b8c901',
    title: 'The Great Gatsby',
    author: 'F. Scott Fitzgerald',
    category: 'Fiction',
    isbn: '9780743273565',
    description:
      'A mysterious millionaire throws lavish parties on Long Island while chasing a love he can never quite reach.',
    totalCopies: 3,
  },
  {
    id: '64b7f1a2c3d4e5f6a7b8c902',
    title: 'Sapiens: A Brief History of Humankind',
    author: 'Yuval Noah Harari',
    category: 'History',
    isbn: '9780062316097',
    description:
      'A sweeping account of how Homo sapiens came to dominate the planet, from foraging bands to global empires.',
    totalCopies: 4,
  },
  {
    id: '64b7f1a2c3d4e5f6a7b8c903',
    title: 'A Brief History of Time',
    author: 'Stephen Hawking',
    category: 'Science',
    isbn: '9780553380163',
    description:
      'An accessible tour of black holes, the big bang, and the nature of time, written for curious non-specialists.',
    totalCopies: 2,
  },
  {
    id: '64b7f1a2c3d4e5f6a7b8c904',
    title: 'The Hobbit',
    author: 'J. R. R. Tolkien',
    category: 'Fiction',
    isbn: '9780547928227',
    description:
      'A comfort-loving hobbit is swept into a quest across Middle-earth to reclaim a treasure guarded by a dragon.',
    totalCopies: 5,
  },
  {
    id: '64b7f1a2c3d4e5f6a7b8c905',
    title: 'Atomic Habits',
    author: 'James Clear',
    category: 'Others',
    isbn: '9780735211292',
    description:
      'A practical guide to building good habits and breaking bad ones through small, repeatable changes.',
    totalCopies: 4,
  },
  {
    id: '64b7f1a2c3d4e5f6a7b8c906',
    title: 'The Very Hungry Caterpillar',
    author: 'Eric Carle',
    category: 'Kids',
    isbn: '9780399226908',
    description:
      'A tiny caterpillar eats its way through the week and emerges as a beautiful butterfly in this picture-book classic.',
    totalCopies: 6,
  },
  {
    id: '64b7f1a2c3d4e5f6a7b8c907',
    title: 'Educated',
    author: 'Tara Westover',
    category: 'Others',
    isbn: '9780399590504',
    description:
      'A memoir about growing up without formal schooling and the long, difficult road to a university education.',
    totalCopies: 3,
  },
  {
    id: '64b7f1a2c3d4e5f6a7b8c908',
    title: 'The Silent Patient',
    author: 'Alex Michaelides',
    category: 'Fiction',
    isbn: '9781250301697',
    description:
      'A psychotherapist becomes obsessed with a painter who stopped speaking after being accused of murder.',
    totalCopies: 2,
  },
  {
    id: '64b7f1a2c3d4e5f6a7b8c909',
    title: 'Cosmos',
    author: 'Carl Sagan',
    category: 'Science',
    isbn: '9780345539434',
    description:
      'A journey through the universe that connects astronomy, biology, and human history in vivid prose.',
    totalCopies: 3,
  },
];

function coverUrl(isbn: string) {
  return `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`;
}

async function seed() {
  await connectToDatabase();

  const books = getDb().collection<BookDocument>('books');
  const borrows = getDb().collection<{ bookId: ObjectId; status: string }>('borrows');

  const now = Date.now();
  let inserted = 0;
  let updated = 0;

  for (const [index, book] of seedBooks.entries()) {
    const result = await books.updateOne(
      { _id: new ObjectId(book.id) },
      {
        $set: {
          title: book.title,
          author: book.author,
          category: book.category,
          imageUrl: coverUrl(book.isbn),
          description: book.description,
          totalCopies: book.totalCopies,
          updatedAt: new Date(now),
        },
        $setOnInsert: {
          availableCopies: book.totalCopies,
          addedBy: DEMO_OWNER,
          createdAt: new Date(now - index * 3_600_000),
        },
      },
      { upsert: true },
    );

    if (result.upsertedCount > 0) {
      inserted += 1;
    } else {
      updated += 1;
    }
  }

  const seedIds = seedBooks.map((book) => new ObjectId(book.id));
  const staleDemoBooks = await books
    .find({ 'addedBy.userId': DEMO_OWNER.userId, _id: { $nin: seedIds } })
    .project<{ _id: ObjectId }>({ _id: 1 })
    .toArray();

  const staleIds = staleDemoBooks.map((book) => book._id);
  let removed = 0;

  if (staleIds.length > 0) {
    const activelyBorrowed = await borrows.distinct('bookId', {
      bookId: { $in: staleIds },
      status: 'active',
    });

    const deletable = staleIds.filter(
      (id) => !activelyBorrowed.some((borrowedId) => borrowedId.equals(id)),
    );

    if (deletable.length > 0) {
      const deleteResult = await books.deleteMany({ _id: { $in: deletable } });
      removed = deleteResult.deletedCount;
    }
  }

  console.log('BookNook seed complete.');
  console.log(`  inserted: ${inserted}`);
  console.log(`  updated:  ${updated}`);
  console.log(`  removed:  ${removed}`);

  await closeDatabase();
}

seed().catch(async (error) => {
  console.error('Seed failed:', error);
  await closeDatabase().catch(() => undefined);
  process.exit(1);
});
