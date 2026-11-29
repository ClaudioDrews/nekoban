/**
 * In-memory level catalog: puzzles, collections, entries, metadata, search.
 */
export class Catalog {
  puzzles = [];
  collections = [];
  entries = [];
  metadata = [];
  ratings = [];
  sources = [];
  bands = [];
  collectionIndex = new Map();
  puzzleIndex = new Map();
  compactLayouts = new Map();
  entriesByCollection = new Map();
  entriesByPuzzle = new Map();
  metadataByCollection = new Map();
  ratingsByCollection = new Map();
  sourceIndex = new Map();
  lowerNames = [];

  static fromCompact(data) {
    const cat = new Catalog();
    data.p.forEach((row) => {
      const puzzle = {
        id: row[0],
        layout: row[1],
        width: row[2],
        height: row[3],
        boxes: row[4],
        targets: row[5],
      };
      cat.puzzles.push(puzzle);
      cat.puzzleIndex.set(puzzle.id, puzzle);
    });
    data.c.forEach((row, i) => {
      cat.collections.push({
        id: row[0],
        name: row[1],
        author: row[2],
        source: row[3],
        category: row[4],
        order: row[5] ?? i,
        catalogDate: row[6],
      });
      cat.collectionIndex.set(row[0], i);
    });
    data.e.forEach((row) => {
      const collectionId = cat.collections[row[0]]?.id;
      const puzzleId = cat.puzzles[row[1]]?.id;
      if (!collectionId || !puzzleId) {
        return;
      }
      const entry = {
        collectionId,
        puzzleId,
        index: row[2],
        name: row[3],
      };
      cat.entries.push(entry);
      if (!cat.entriesByCollection.has(collectionId)) {
        cat.entriesByCollection.set(collectionId, []);
      }
      cat.entriesByCollection.get(collectionId).push(entry);
      if (!cat.entriesByPuzzle.has(puzzleId)) {
        cat.entriesByPuzzle.set(puzzleId, []);
      }
      cat.entriesByPuzzle.get(puzzleId).push(entry);
    });
    data.m.forEach((row) => {
      const collectionId = cat.collections[row[0]]?.id;
      if (!collectionId) {
        return;
      }
      const meta = {
        collectionId,
        sourceId: row[1],
        field: row[2],
        value: row[3],
        valueType: row[4],
        attribution: row[5],
      };
      cat.metadata.push(meta);
      if (!cat.metadataByCollection.has(collectionId)) {
        cat.metadataByCollection.set(collectionId, []);
      }
      cat.metadataByCollection.get(collectionId).push(meta);
    });
    data.d.forEach((row) => {
      const collectionId = cat.collections[row[0]]?.id;
      if (!collectionId) {
        return;
      }
      const rating = {
        collectionId,
        scaleId: row[1],
        numericValue: row[2],
        category: row[3],
        statement: row[4],
        attribution: row[5],
        sourceId: row[6],
        confidence: row[7],
      };
      cat.ratings.push(rating);
      if (!cat.ratingsByCollection.has(collectionId)) {
        cat.ratingsByCollection.set(collectionId, []);
      }
      cat.ratingsByCollection.get(collectionId).push(rating);
    });
    data.s.forEach((row) => {
      const source = {
        id: row[0],
        title: row[1],
        url: row[2],
        publisher: row[3],
        author: row[4],
        notes: row[5],
      };
      cat.sources.push(source);
      cat.sourceIndex.set(source.id, source);
    });
    data.b.forEach((row) => {
      cat.bands.push({
        scaleId: row[0],
        label: row[1],
        min: row[2],
        max: row[3],
      });
    });
    cat.lowerNames = cat.entries.map((entry) => {
      return (entry.name ?? "").toLocaleLowerCase();
    });
    return cat;
  }

  collection(id) {
    const index = this.collectionIndex.get(id);
    if (index === undefined) {
      return null;
    } else {
      return this.collections[index];
    }
  }

  puzzle(id) {
    return this.puzzleIndex.get(id) ?? null;
  }

  source(id) {
    return this.sourceIndex.get(id) ?? null;
  }

  entriesOf(id) {
    return this.entriesByCollection.get(id) ?? [];
  }

  occurrences(puzzleId) {
    return (this.entriesByPuzzle.get(puzzleId) ?? []).map((entry) => ({
      collection: this.collection(entry.collectionId),
      index: entry.index,
      name: entry.name,
    }));
  }

  metadataOf(id) {
    return this.metadataByCollection.get(id) ?? [];
  }

  difficultyOf(id) {
    return this.ratingsByCollection.get(id) ?? [];
  }

  puzzleOf(collectionId, index) {
    const entry = this.entriesOf(collectionId).find((e) => e.index === index);
    if (entry) {
      return this.puzzle(entry.puzzleId);
    } else {
      return null;
    }
  }

  entryOf(collectionId, puzzleId) {
    return this.entriesOf(collectionId).find((e) => e.puzzleId === puzzleId) ?? null;
  }

  search(query, options = {}) {
    const q = query.trim().toLocaleLowerCase();
    if (!q) {
      return [];
    }
    const limit = options.limit ?? 120;
    const results = [];
    const matchesCollection = this.collections.some((c) => c.name.toLocaleLowerCase().includes(q));
    const compactQuery = q.replace(/\s+/g, "");
    const searchLayout = compactQuery.length >= 8;
    for (let i = 0; i < this.entries.length && results.length < limit; i++) {
      const entry = this.entries[i];
      const collection = this.collection(entry.collectionId);
      if (!collection || (options.source && collection.source !== options.source)) {
        continue;
      }
      const puzzle = this.puzzle(entry.puzzleId);
      if (
        !puzzle ||
        (options.minBoxes != null && puzzle.boxes < options.minBoxes) ||
        (options.maxBoxes != null && puzzle.boxes > options.maxBoxes)
      ) {
        continue;
      }
      const name = this.lowerNames[i];
      let matched = null;
      if (name.includes(q)) {
        matched = "name";
      } else if (searchLayout && this.compactLayout(puzzle).includes(compactQuery)) {
        matched = "layout";
      } else if (matchesCollection && collection.name.toLocaleLowerCase().includes(q)) {
        matched = "collection";
      }
      if (matched) {
        results.push({
          collection,
          entry,
          puzzle,
          matched,
        });
      }
    }
    return results;
  }

  compactLayout(puzzle) {
    let compact = this.compactLayouts.get(puzzle.id);
    if (compact === undefined) {
      compact = puzzle.layout.toLocaleLowerCase().replace(/\s+/g, "");
      this.compactLayouts.set(puzzle.id, compact);
    }
    return compact;
  }

  stats() {
    const duplicates = this.entries.length - this.puzzles.length;
    return {
      collections: this.collections.length,
      puzzles: this.puzzles.length,
      entries: this.entries.length,
      duplicates,
    };
  }
}
