import { memoryOperations } from './shortTermMemoryStore.js';
import chalk from 'chalk';

export class MemoryManager {
  constructor() {
    this.operations = memoryOperations;
  }

  /**
   * Save user message
   */
  saveUserMessage(conversationId, content, messageNumber) {
    try {
      this.operations.saveMessage(conversationId, 'user', content, messageNumber);
      console.log(chalk.dim(`💬 Saved user message #${messageNumber}`));
    } catch (error) {
      console.error(chalk.red('❌ Error saving user message:'), error);
      throw error;
    }
  }

  /**
   * Save AI message
   */
  saveAIMessage(conversationId, content, messageNumber) {
    try {
      this.operations.saveMessage(conversationId, 'model', content, messageNumber);
      console.log(chalk.dim(`🤖 Saved AI message #${messageNumber}`));
    } catch (error) {
      console.error(chalk.red('❌ Error saving AI message:'), error);
      throw error;
    }
  }

  /**
   * Get conversation summary
   */
  getSummary(conversationId) {
    try {
      return this.operations.getSummary(conversationId);
    } catch (error) {
      console.error(chalk.red('❌ Error getting summary:'), error);
      return null;
    }
  }

  /**
   * Save conversation summary
   */
  saveSummary(conversationId, summary, messageCount) {
    try {
      this.operations.saveSummary(conversationId, summary, messageCount);
      console.log(chalk.dim(`📝 Saved summary for conversation ${conversationId.slice(0, 8)}...`));
    } catch (error) {
      console.error(chalk.red('❌ Error saving summary:'), error);
      throw error;
    }
  }

  /**
   * Get recent messages after a certain point
   */
  getRecentMessages(conversationId, afterMessageNumber = 0) {
    try {
      return this.operations.getRecentMessages(conversationId, afterMessageNumber);
    } catch (error) {
      console.error(chalk.red('❌ Error getting recent messages:'), error);
      return [];
    }
  }

  /**
   * Delete old messages up to a certain point
   */
  deleteOldMessages(conversationId, upToMessageNumber) {
    try {
      const result = this.operations.deleteOldMessages(conversationId, upToMessageNumber);
      console.log(chalk.dim(`🗑️ Cleaned up ${result.changes} old messages`));
      return result;
    } catch (error) {
      console.error(chalk.red('❌ Error deleting old messages:'), error);
      throw error;
    }
  }

  /**
   * Get conversation list
   */
  getConversationList(limit = 20) {
    try {
      return this.operations.getConversationList(limit);
    } catch (error) {
      console.error(chalk.red('❌ Error getting conversation list:'), error);
      return [];
    }
  }

  /**
   * Get database statistics
   */
  getStats() {
    try {
      return this.operations.getStats();
    } catch (error) {
      console.error(chalk.red('❌ Error getting database stats:'), error);
      return null;
    }
  }

  /**
   * Delete a conversation
   */
  deleteConversation(conversationId) {
    try {
      return this.operations.deleteSummary(conversationId);
    } catch (error) {
      console.error(chalk.red('❌ Error deleting conversation:'), error);
      throw error;
    }
  }

  /**
   * Cleanup old conversations
   */
  cleanup(daysOld = 30) {
    try {
      return this.operations.cleanup(daysOld);
    } catch (error) {
      console.error(chalk.red('❌ Error during cleanup:'), error);
      throw error;
    }
  }

  /**
   * Health check
   */
  healthCheck() {
    try {
      return this.operations.healthCheck();
    } catch (error) {
      console.error(chalk.red('❌ Database health check failed:'), error);
      return false;
    }
  }
}
