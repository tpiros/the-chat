import chalk from 'chalk';
import { logger } from '../utils/logger.js';

export class EmbeddingService {
  constructor(genAI, embeddingDimension = 768) {
    this.genAI = genAI;
    this.embeddingDimension = embeddingDimension;
  }

  /**
   * Create embedding for text using Google's Gemini embedding model
   */
  async createEmbedding(text) {
    try {
      logger.verbose(chalk.dim(`🔤 Creating embedding for text: "${text.slice(0, 50)}..."`));

      const result = await this.genAI.models.embedContent({
        model: 'gemini-embedding-001',
        contents: text,
        config: {
          outputDimensionality: 768,
        },
      });

      if (result.embeddings && result.embeddings[0].values) {
        const embedding = result.embeddings[0].values; // Return the actual arrayexit
        return embedding; // Return the values array, not the whole object
      } else {
        logger.verbose(chalk.yellow('⚠️ No valid embedding found in response'));
        throw new Error('No valid embedding returned by SDK');
      }
    } catch (error) {
      logger.error(chalk.red('❌ Error creating Gemini embedding:'), error.message);
      throw error;
    }
  }

  /**
   * Calculate cosine similarity between two vectors
   */
  cosineSimilarity(vecA, vecB) {
    if (vecA.length !== vecB.length) {
      logger.verbose(chalk.yellow(`⚠️ Vector dimension mismatch: ${vecA.length} vs ${vecB.length}`));
      return 0;
    }

    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < vecA.length; i++) {
      dotProduct += vecA[i] * vecB[i];
      normA += vecA[i] * vecA[i];
      normB += vecB[i] * vecB[i];
    }

    const norm = Math.sqrt(normA) * Math.sqrt(normB);
    return norm > 0 ? dotProduct / norm : 0;
  }

  /**
   * Batch create embeddings for multiple texts using Gemini API
   */
  async createBatchEmbeddings(texts) {
    logger.verbose(chalk.dim(`📊 Creating ${texts.length} Gemini embeddings...`));

    const embeddings = [];
    const batchSize = 5; // Process in small batches to avoid rate limits

    for (let i = 0; i < texts.length; i += batchSize) {
      const batch = texts.slice(i, i + batchSize);
      logger.verbose(
        chalk.dim(
          `📦 Processing batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(texts.length / batchSize)}`,
        ),
      );

      const batchPromises = batch.map((text) => this.createEmbedding(text));
      const batchEmbeddings = await Promise.all(batchPromises);
      embeddings.push(...batchEmbeddings);

      // Small delay between batches to be respectful to the API
      if (i + batchSize < texts.length) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }

    logger.verbose(chalk.dim(`✅ Created ${embeddings.length} embeddings`));
    return embeddings;
  }

  /**
   * Find most similar texts from a collection
   */
  findMostSimilar(queryEmbedding, textEmbeddings, texts, topK = 5) {
    logger.verbose(
      chalk.dim(`🔍 Finding top ${topK} most similar texts from ${texts.length} candidates`),
    );

    const similarities = textEmbeddings.map((embedding, index) => ({
      text: texts[index],
      similarity: this.cosineSimilarity(queryEmbedding, embedding),
      index: index,
    }));

    const results = similarities.sort((a, b) => b.similarity - a.similarity).slice(0, topK);

    logger.verbose(
      chalk.dim(
        `📊 Top similarity scores: ${results.map((r) => r.similarity.toFixed(3)).join(', ')}`,
      ),
    );
    return results;
  }
}
