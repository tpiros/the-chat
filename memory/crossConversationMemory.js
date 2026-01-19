import { longTermMemoryOperations } from './longTermMemoryStore.js';
import chalk from 'chalk';

export class CrossConversationMemory {
  constructor() {
    this.longTermMemory = longTermMemoryOperations;
  }

  /**
   * Get relevant memories from other conversations
   */
  async getRelevantMemories(query) {
    try {
      const context = await this.longTermMemory.getRelevantContext(query, {
        maxSummaries: 2,
        maxFacts: 3,
      });

      const memories = [];

      // Add summaries
      context.summaries.forEach((summary) => {
        memories.push({
          content: summary.content,
          type: 'summary',
          similarity: summary.similarity || summary.score,
        });
      });

      // Add critical facts
      context.criticalFacts.forEach((fact) => {
        memories.push({
          content: fact.content,
          type: 'fact',
          category: fact.category,
          similarity: fact.similarity || fact.score,
        });
      });

      if (memories.length > 0) {
        console.log(chalk.dim(`🔗 Found ${memories.length} relevant cross-conversation memories`));
      }

      return memories;
    } catch (error) {
      console.error(chalk.red('❌ Error retrieving cross-conversation memories:'), error);
      return [];
    }
  }

  /**
   * Store critical facts in long-term memory
   */
  async storeCriticalFacts(criticalFacts, conversationId) {
    console.log(
      chalk.dim(`💾 Storing ${criticalFacts.length} critical facts to long-term memory...`),
    );

    for (const fact of criticalFacts) {
      try {
        await this.longTermMemory.storeCriticalFact(fact.fact, {
          conversationId: conversationId,
          category: fact.category,
          importance: fact.importance,
          confidence: fact.confidence,
        });
        console.log(chalk.dim(`✅ Stored critical fact: "${fact.fact.slice(0, 30)}..."`));
      } catch (error) {
        console.error(chalk.red(`❌ Failed to store critical fact:`), error.message);
      }
    }
  }

  /**
   * Search long-term memories
   */
  async searchMemories(query, type = null) {
    try {
      if (type === 'facts') {
        return await this.longTermMemory.searchCriticalFacts(query, 10);
      } else if (type === 'summaries') {
        return await this.longTermMemory.searchSummaries(query, 10);
      } else {
        return await this.longTermMemory.getRelevantContext(query, {
          maxSummaries: 5,
          maxFacts: 5,
        });
      }
    } catch (error) {
      console.error(chalk.red('❌ Error searching long-term memories:'), error);
      return [];
    }
  }

  /**
   * Get long-term memory statistics
   */
  async getStats() {
    try {
      return await this.longTermMemory.getMemoryStats();
    } catch (error) {
      console.error(chalk.red('❌ Error getting long-term memory stats:'), error);
      return { totalMemories: 0, summaries: 0, criticalFacts: 0, categories: {} };
    }
  }

  /**
   * Cleanup old memories
   */
  async cleanup(daysOld = 365) {
    try {
      return await this.longTermMemory.cleanupOldMemories(daysOld);
    } catch (error) {
      console.error(chalk.red('❌ Error cleaning up long-term memories:'), error);
      return 0;
    }
  }
}
