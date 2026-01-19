import { Firestore, FieldValue } from '@google-cloud/firestore';
import { logger } from '../utils/logger.js';
import { GoogleGenAI } from '@google/genai';
import chalk from 'chalk';
import { EmbeddingService } from '../services/embeddingService.js';

// Initialize Google Cloud Firestore
const firestore = new Firestore({
  projectId: process.env.GOOGLE_CLOUD_PROJECT_ID,
  // Uses Application Default Credentials (ADC) from gcloud CLI
});

// Initialize Google AI for embeddings
const genAI = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

class LongTermMemoryStore {
  constructor(userId = 'default_user') {
    this.userId = userId;
    this.memoryVectorsCollection = 'memoryVectors';
    this.db = firestore;
    this.embeddingDimension = 768;
    this.embeddingService = new EmbeddingService(genAI, this.embeddingDimension);
  }

  /**
   * Store conversation summary in long-term memory
   */
  async storeSummary(summary, metadata = {}) {
    logger.verbose(chalk.dim(`📝 Attempting to store summary: "${summary.slice(0, 50)}..."`));

    const embedding = await this.embeddingService.createEmbedding(summary);
    logger.verbose(chalk.dim(`📊 Created embedding`));

    const document = {
      userId: this.userId,
      content: summary,
      embedding: FieldValue.vector(embedding),
      conversationId: metadata.conversationId,
      messageCount: metadata.messageCount || 0,
      timestamp: new Date(),
      type: 'conversation_summary',
      category: 'summary',
      importance: 0.7,
      confidence: 0.9,
      metadata: metadata,
    };

    logger.verbose(
      chalk.dim(
        `📝 Summary document to store:`,
        JSON.stringify(
          {
            userId: document.userId,
            content: document.content.slice(0, 50) + '...',
            conversationId: document.conversationId,
            type: document.type,
          },
          null,
          2,
        ),
      ),
    );

    const docRef = await this.db.collection(this.memoryVectorsCollection).add(document);
    logger.verbose(chalk.dim(`✅ Successfully stored summary in Firestore with ID: ${docRef.id}`));
    return docRef.id;
  }

  /**
   * Store critical fact in long-term memory
   */
  async storeCriticalFact(fact, metadata = {}) {
    logger.verbose(chalk.dim(`🔍 Attempting to store critical fact: "${fact.slice(0, 50)}..."`));

    // Check for similar existing facts before storing
    const existingFacts = await this.searchCriticalFacts(fact, 3);

    // If we find very similar facts (high similarity threshold), consider it a duplicate
    const duplicateThreshold = 0.65; // Adjust this value based on your needs
    const isDuplicate = existingFacts.some((existing) => existing.similarity >= duplicateThreshold);

    if (isDuplicate) {
      logger.verbose(
        chalk.yellow(`⚠️ Similar fact already exists, skipping storage: "${fact.slice(0, 50)}..."`),
      );
      logger.verbose(
        chalk.dim(
          `   Most similar: "${existingFacts[0].content.slice(0, 50)}..." (${existingFacts[0].similarity.toFixed(3)})`,
        ),
      );
      return {
        id: existingFacts[0].id,
        action: 'duplicate_skipped',
        message: 'Similar fact already exists',
      };
    }

    const embedding = await this.embeddingService.createEmbedding(fact);
    logger.verbose(chalk.dim(`📊 Created embedding`));

    const document = {
      userId: this.userId,
      content: fact,
      embedding: FieldValue.vector(embedding),
      conversationId: metadata.conversationId,
      category: metadata.category || 'general',
      importance: metadata.importance || 0.8,
      confidence: metadata.confidence || 0.8,
      timestamp: new Date(),
      type: 'critical_fact',
      metadata: metadata,
    };

    logger.verbose(
      chalk.dim(
        `📝 Document to store:`,
        JSON.stringify(
          {
            userId: document.userId,
            content: document.content.slice(0, 50) + '...',
            category: document.category,
            importance: document.importance,
            type: document.type,
          },
          null,
          2,
        ),
      ),
    );

    const docRef = await this.db.collection(this.memoryVectorsCollection).add(document);
    logger.verbose(
      chalk.dim(`✅ Successfully stored critical fact in Firestore with ID: ${docRef.id}`),
    );
    return {
      id: docRef.id,
      action: 'stored',
      message: 'Successfully stored new fact',
    };
  }

  /**
   * Vector search with pre-computed embedding (main search method)
   */
  async vectorSearchWithEmbedding(queryEmbedding, options = {}) {
    const {
      limit = 10,
      type = null,
      category = null,
      minImportance = 0.0,
      minConfidence = 0.0,
      similarityThreshold = 0.3,
    } = options;

    logger.verbose(
      chalk.dim(`🔍 Vector search with pre-computed embedding (type: ${type}, limit: ${limit})`),
    );
    logger.verbose(chalk.dim(`📊 Query embedding dimensions: ${queryEmbedding.length}`));

    // Build Firestore query with only equality filters
    let query = this.db.collection(this.memoryVectorsCollection);
    query = query.where('userId', '==', this.userId);
    logger.verbose(chalk.dim(`🔍 Added userId filter: ${this.userId}`));

    if (type) {
      query = query.where('type', '==', type);
      logger.verbose(chalk.dim(`🔍 Added type filter: ${type}`));
    }

    if (category) {
      query = query.where('category', '==', category);
      logger.verbose(chalk.dim(`🔍 Added category filter: ${category}`));
    }

    // Build the vector query with distanceResultField
    const vectorQueryOptions = {
      vectorField: 'embedding',
      queryVector: queryEmbedding,
      limit: Math.min(limit * 3, 50),
      distanceMeasure: 'COSINE',
      distanceResultField: 'vector_distance', // This is the key addition!
    };

    logger.verbose(chalk.dim(`🚀 Executing Firestore vector search with distance field...`));
    const vectorQuery = query.findNearest(vectorQueryOptions);
    const snapshot = await vectorQuery.get();

    logger.verbose(chalk.dim(`📊 Raw Firestore results: ${snapshot.size} documents`));

    const results = [];
    snapshot.forEach((doc) => {
      const data = doc.data();

      // Get the distance from the specified field
      const distance = doc.get('vector_distance') || 0;
      const similarity = 1 - distance;

      // Convert to numbers before comparison
      const importance = Number(data.importance) || 0;
      const confidence = Number(data.confidence) || 0;

      // Apply importance and confidence filters
      if (importance < minImportance || confidence < minConfidence) {
        logger.verbose(
          chalk.dim(
            `⚖️ Filtered out: importance ${importance} < ${minImportance} or confidence ${confidence} < ${minConfidence}`,
          ),
        );
        return;
      }

      // Apply similarity threshold
      if (similarity < similarityThreshold) {
        logger.verbose(
          chalk.dim(
            `🔍 Filtered out: similarity ${similarity.toFixed(3)} < ${similarityThreshold}`,
          ),
        );
        return;
      }

      logger.verbose(
        chalk.dim(
          `✅ Including result: "${data.content?.slice(0, 30)}..." similarity: ${similarity.toFixed(3)}`,
        ),
      );

      results.push({
        id: doc.id,
        content: data.content,
        similarity: similarity,
        distance: distance,
        type: data.type,
        category: data.category,
        importance: importance,
        confidence: confidence,
        conversationId: data.conversationId,
        timestamp: data.timestamp,
        score: similarity * importance,
      });
    });

    // Sort by combined score and limit results
    const sortedResults = results.sort((a, b) => b.score - a.score).slice(0, limit);

    logger.verbose(
      chalk.dim(
        `✅ Vector search completed: ${sortedResults.length} results found after filtering`,
      ),
    );

    return sortedResults;
  }

  /**
   * Vector search with text query (creates embedding first)
   */
  async vectorSearch(queryText, options = {}) {
    logger.verbose(chalk.dim(`🔍 Performing vector search for: "${queryText.slice(0, 50)}..."`));

    const queryEmbedding = await this.embeddingService.createEmbedding(queryText);
    logger.verbose(chalk.dim(`📊 Query embedding created`));

    return await this.vectorSearchWithEmbedding(queryEmbedding, options);
  }

  /**
   * Search conversation summaries
   */
  async searchSummaries(queryText, maxResults = 3) {
    return await this.vectorSearch(queryText, {
      type: 'conversation_summary',
      limit: maxResults,
      minImportance: 0.5,
    });
  }

  /**
   * Search critical facts
   */
  async searchCriticalFacts(queryText, maxResults = 5) {
    return await this.vectorSearch(queryText, {
      type: 'critical_fact',
      limit: maxResults,
      minImportance: 0.7,
      minConfidence: 0.7,
    });
  }

  /**
   * Get facts by category
   */
  async getCriticalFactsByCategory(category) {
    const snapshot = await this.db
      .collection(this.memoryVectorsCollection)
      .where('userId', '==', this.userId)
      .where('type', '==', 'critical_fact')
      .where('category', '==', category)
      .orderBy('importance', 'desc')
      .get();

    const facts = [];
    snapshot.forEach((doc) => {
      const data = doc.data();
      facts.push({
        id: doc.id,
        content: data.content,
        category: data.category,
        importance: data.importance,
        confidence: data.confidence,
        timestamp: data.timestamp,
      });
    });

    return facts;
  }

  /**
   * Get comprehensive context for a query with optimized embedding creation
   */
  async getRelevantContext(queryText, options = {}) {
    const { maxSummaries = 2, maxFacts = 5 } = options;

    logger.verbose(chalk.dim(`🔍 Getting relevant context for: "${queryText.slice(0, 50)}..."`));

    // Create the query embedding once and reuse it for both searches
    const queryEmbedding = await this.embeddingService.createEmbedding(queryText);
    logger.verbose(chalk.dim(`📊 Created shared query embedding`));

    // Perform both searches with the same embedding
    const [summaries, allFacts] = await Promise.all([
      // Search for conversation summaries
      this.vectorSearchWithEmbedding(queryEmbedding, {
        type: 'conversation_summary',
        limit: maxSummaries,
        minImportance: 0.5,
        similarityThreshold: 0.3,
      }),
      // Search for ALL critical facts (regardless of category)
      this.vectorSearchWithEmbedding(queryEmbedding, {
        type: 'critical_fact',
        limit: maxFacts * 2, // Get more results to ensure we have enough
        minImportance: 0.7,
        minConfidence: 0.7,
        similarityThreshold: 0.3,
      }),
    ]);

    // Optionally, you could also search by specific categories if needed:
    // For now, let's keep it simple and just search all critical facts

    logger.verbose(
      chalk.dim(
        `📋 Context search completed: ${summaries.length} summaries, ${allFacts.length} facts`,
      ),
    );

    return {
      summaries: summaries,
      criticalFacts: allFacts.slice(0, maxFacts), // Limit to requested number
      totalItems: summaries.length + Math.min(allFacts.length, maxFacts),
    };
  }

  /**
   * Get all memories for a specific conversation
   */
  async getConversationMemories(conversationId) {
    const snapshot = await this.db
      .collection(this.memoryVectorsCollection)
      .where('userId', '==', this.userId)
      .where('conversationId', '==', conversationId)
      .orderBy('timestamp', 'desc')
      .get();

    const memories = [];
    snapshot.forEach((doc) => {
      const data = doc.data();
      memories.push({
        id: doc.id,
        content: data.content,
        type: data.type,
        category: data.category,
        importance: data.importance,
        timestamp: data.timestamp,
      });
    });

    return memories;
  }

  /**
   * Clean up old memories
   */
  async cleanupOldMemories(olderThanDays = 365) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

    const snapshot = await this.db
      .collection(this.memoryVectorsCollection)
      .where('userId', '==', this.userId)
      .where('timestamp', '<', cutoffDate)
      .get();

    const batch = this.db.batch();
    let deleteCount = 0;

    snapshot.forEach((doc) => {
      batch.delete(doc.ref);
      deleteCount++;
    });

    if (deleteCount > 0) {
      await batch.commit();
      logger.verbose(chalk.dim(`🧹 Cleaned up ${deleteCount} old memories`));
    }

    return deleteCount;
  }

  /**
   * Get memory statistics
   */
  async getMemoryStats() {
    const snapshot = await this.db
      .collection(this.memoryVectorsCollection)
      .where('userId', '==', this.userId)
      .get();

    const stats = {
      totalMemories: 0,
      summaries: 0,
      criticalFacts: 0,
      categories: {},
      userId: this.userId,
    };

    snapshot.forEach((doc) => {
      const data = doc.data();
      stats.totalMemories++;

      if (data.type === 'conversation_summary') {
        stats.summaries++;
      } else if (data.type === 'critical_fact') {
        stats.criticalFacts++;
      }

      const category = data.category || 'unknown';
      stats.categories[category] = (stats.categories[category] || 0) + 1;
    });

    return stats;
  }
}

// Export operations object similar to shortTermMemoryStore
export const longTermMemoryOperations = {
  createStore: (userId) => new LongTermMemoryStore(userId),

  // Convenience methods for default user
  defaultStore: new LongTermMemoryStore(),

  storeSummary: (summary, metadata) =>
    longTermMemoryOperations.defaultStore.storeSummary(summary, metadata),
  storeCriticalFact: (fact, metadata) =>
    longTermMemoryOperations.defaultStore.storeCriticalFact(fact, metadata),
  searchSummaries: (query, limit) =>
    longTermMemoryOperations.defaultStore.searchSummaries(query, limit),
  searchCriticalFacts: (query, limit) =>
    longTermMemoryOperations.defaultStore.searchCriticalFacts(query, limit),
  getRelevantContext: (query, options) =>
    longTermMemoryOperations.defaultStore.getRelevantContext(query, options),
  getCriticalFactsByCategory: (category) =>
    longTermMemoryOperations.defaultStore.getCriticalFactsByCategory(category),
  getMemoryStats: () => longTermMemoryOperations.defaultStore.getMemoryStats(),
  cleanupOldMemories: (days) => longTermMemoryOperations.defaultStore.cleanupOldMemories(days),
};

export { LongTermMemoryStore };
export default longTermMemoryOperations;
