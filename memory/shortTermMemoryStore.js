import Database from 'better-sqlite3';
import { logger } from '../utils/logger.js';
import chalk from 'chalk';

const dbPath = 'memory.db';
const db = new Database(dbPath);

// Enable WAL mode for better performance
db.pragma('journal_mode = WAL');

// Create table for short-term memory if it doesn't exist
db.exec(`
  CREATE TABLE IF NOT EXISTS short_term_memory (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id TEXT NOT NULL,
    summary TEXT NOT NULL,
    message_count INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

// Create table for individual messages
db.exec(`
  CREATE TABLE IF NOT EXISTS conversation_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('user', 'model')),
    content TEXT NOT NULL,
    message_number INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

// Add UNIQUE constraint if it doesn't exist (for existing databases)
try {
  db.exec(
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_conversation_id ON short_term_memory(conversation_id)`,
  );
} catch (error) {
  // Index might already exist, ignore error
}

// Create index for faster message lookups
db.exec(`
  CREATE INDEX IF NOT EXISTS idx_conversation_messages
  ON conversation_messages(conversation_id, message_number)
`);

// Create index for faster lookups
db.exec(`
  CREATE INDEX IF NOT EXISTS idx_conversation_id
  ON short_term_memory(conversation_id)
`);

// Database operations for short-term memory
export const memoryOperations = {
  // Get the latest summary for a conversation, or create placeholder if messages exist
  getSummary: (conversationId) => {
    try {
      // First check if there's an actual summary
      const summaryStmt = db.prepare(`
        SELECT summary, message_count, updated_at, created_at
        FROM short_term_memory
        WHERE conversation_id = ?
        ORDER BY updated_at DESC
        LIMIT 1
      `);
      const summary = summaryStmt.get(conversationId);

      if (summary) {
        if (summary.summary && summary.summary.trim() !== '') {
          logger.verbose(
            chalk.dim(
              `📋 Found summary for conversation ${conversationId.slice(0, 8)}... with ${summary.message_count} messages`,
            ),
          );
          return summary;
        } else {
          logger.verbose(
            chalk.dim(
              `📝 Found summary record but content is empty for conversation ${conversationId.slice(0, 8)}...`,
            ),
          );
        }
      }

      // If no summary exists, check if there are messages for this conversation
      const messagesStmt = db.prepare(`
        SELECT
          COUNT(*) as message_count,
          MIN(created_at) as created_at,
          MAX(created_at) as updated_at
        FROM conversation_messages
        WHERE conversation_id = ?
      `);
      const messageInfo = messagesStmt.get(conversationId);

      if (messageInfo && messageInfo.message_count > 0) {
        logger.verbose(
          chalk.dim(
            `📝 No summary found for conversation ${conversationId.slice(0, 8)}..., but found ${messageInfo.message_count} messages`,
          ),
        );
        // Return a placeholder summary object
        return {
          summary: null,
          message_count: 0, // Set to 0 so all messages are considered "recent"
          updated_at: messageInfo.updated_at,
          created_at: messageInfo.created_at,
        };
      }

      logger.verbose(
        chalk.dim(
          `📭 No summary or messages found for conversation ${conversationId.slice(0, 8)}...`,
        ),
      );
      return null;
    } catch (error) {
      logger.error(chalk.red('❌ Error getting summary:'), error);
      return null;
    }
  },

  // Save or update summary (using manual check for compatibility)
  saveSummary: (conversationId, summary, messageCount) => {
    try {
      const now = new Date().toISOString();

      // Check if conversation already exists - BUT don't call getSummary recursively!
      // Instead, check directly in the database
      const existingStmt = db.prepare(`
        SELECT summary FROM short_term_memory WHERE conversation_id = ?
      `);
      const existing = existingStmt.get(conversationId);

      let result;
      if (existing && existing.summary !== null && existing.summary.trim() !== '') {
        // Update existing record
        const stmt = db.prepare(`
          UPDATE short_term_memory
          SET summary = ?, message_count = ?, updated_at = ?
          WHERE conversation_id = ?
        `);
        result = stmt.run(summary, messageCount, now, conversationId);
        logger.verbose(
          chalk.dim(
            `💾 Summary updated for conversation ${conversationId.slice(0, 8)}... (${result.changes} rows affected)`,
          ),
        );
      } else {
        // Insert new record (or replace placeholder)
        const stmt = db.prepare(`
          INSERT OR REPLACE INTO short_term_memory (conversation_id, summary, message_count, created_at, updated_at)
          VALUES (?, ?, ?, COALESCE((SELECT created_at FROM short_term_memory WHERE conversation_id = ?), ?), ?)
        `);
        result = stmt.run(conversationId, summary, messageCount, conversationId, now, now);
        logger.verbose(
          chalk.dim(
            `💾 Summary saved for conversation ${conversationId.slice(0, 8)}... (${result.changes} rows affected)`,
          ),
        );
      }

      return result;
    } catch (error) {
      logger.error(chalk.red('❌ Error saving summary:'), error);
      throw error;
    }
  },

  // Save a single message
  saveMessage: (conversationId, role, content, messageNumber) => {
    try {
      const stmt = db.prepare(`
        INSERT INTO conversation_messages (conversation_id, role, content, message_number, created_at)
        VALUES (?, ?, ?, ?, ?)
      `);
      const now = new Date().toISOString();
      const result = stmt.run(conversationId, role, content, messageNumber, now);
      return result;
    } catch (error) {
      logger.error(chalk.red('❌ Error saving message:'), error);
      throw error;
    }
  },

  // Get messages for a conversation after the last summary
  getRecentMessages: (conversationId, afterMessageNumber = 0) => {
    try {
      const stmt = db.prepare(`
        SELECT role, content, message_number, created_at
        FROM conversation_messages
        WHERE conversation_id = ? AND message_number > ?
        ORDER BY message_number ASC
      `);
      return stmt.all(conversationId, afterMessageNumber);
    } catch (error) {
      logger.error(chalk.red('❌ Error getting recent messages:'), error);
      return [];
    }
  },

  // Delete old messages up to a certain message number
  deleteOldMessages: (conversationId, upToMessageNumber) => {
    try {
      const stmt = db.prepare(`
        DELETE FROM conversation_messages
        WHERE conversation_id = ? AND message_number <= ?
      `);
      const result = stmt.run(conversationId, upToMessageNumber);
      logger.verbose(
        chalk.dim(
          `🗑️ Deleted ${result.changes} old message(s) for conversation ${conversationId.slice(0, 8)}...`,
        ),
      );
      return result;
    } catch (error) {
      logger.error(chalk.red('❌ Error deleting old messages:'), error);
      throw error;
    }
  },

  // Get all summaries for debugging/viewing
  getAllSummaries: () => {
    try {
      const stmt = db.prepare(`
        SELECT * FROM short_term_memory
        ORDER BY updated_at DESC
      `);
      return stmt.all();
    } catch (error) {
      logger.error(chalk.red('❌ Error getting all summaries:'), error);
      return [];
    }
  },

  // Delete summary and all messages for a conversation
  deleteSummary: (conversationId) => {
    try {
      const transaction = db.transaction(() => {
        // Delete messages first
        const messagesStmt = db.prepare(`
          DELETE FROM conversation_messages
          WHERE conversation_id = ?
        `);
        const messagesResult = messagesStmt.run(conversationId);

        // Delete summary
        const summaryStmt = db.prepare(`
          DELETE FROM short_term_memory
          WHERE conversation_id = ?
        `);
        const summaryResult = summaryStmt.run(conversationId);

        logger.verbose(
          chalk.dim(
            `🗑️ Deleted ${messagesResult.changes} message(s) and ${summaryResult.changes} summary record(s) for conversation ${conversationId.slice(0, 8)}...`,
          ),
        );
        return { messages: messagesResult.changes, summary: summaryResult.changes };
      });

      return transaction();
    } catch (error) {
      logger.error(chalk.red('❌ Error deleting conversation:'), error);
      throw error;
    }
  },

  // Get conversation list with preview - now includes conversations without summaries
  getConversationList: (limit = 20) => {
    try {
      // First, get conversations with summaries
      const conversationsWithSummaries = db
        .prepare(
          `
        SELECT
          conversation_id,
          CASE
            WHEN LENGTH(summary) > 100
            THEN SUBSTR(summary, 1, 97) || '...'
            ELSE summary
          END as preview,
          message_count,
          created_at,
          updated_at,
          datetime(updated_at, 'localtime') as last_activity_local,
          'summary' as source
        FROM short_term_memory
        ORDER BY updated_at DESC
      `,
        )
        .all();

      // Then, get conversations that only have messages but no summary yet
      const conversationsWithoutSummaries = db
        .prepare(
          `
        SELECT DISTINCT
          conversation_id,
          'New conversation (' || COUNT(*) || ' messages)' as preview,
          COUNT(*) as message_count,
          MIN(created_at) as created_at,
          MAX(created_at) as updated_at,
          datetime(MAX(created_at), 'localtime') as last_activity_local,
          'messages' as source
        FROM conversation_messages
        WHERE conversation_id NOT IN (
          SELECT conversation_id FROM short_term_memory
        )
        GROUP BY conversation_id
        ORDER BY MAX(created_at) DESC
      `,
        )
        .all();

      // Combine both lists and sort by most recent activity
      const allConversations = [...conversationsWithSummaries, ...conversationsWithoutSummaries]
        .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))
        .slice(0, limit);

      logger.verbose(
        chalk.dim(
          `📋 Found ${allConversations.length} conversations (${conversationsWithSummaries.length} with summaries, ${conversationsWithoutSummaries.length} message-only)`,
        ),
      );

      return allConversations;
    } catch (error) {
      logger.error(chalk.red('❌ Error getting conversation list:'), error);
      return [];
    }
  },

  // Get conversation statistics
  getStats: () => {
    try {
      const stmt = db.prepare(`
        SELECT
          COUNT(*) as total_conversations,
          AVG(message_count) as avg_messages,
          MAX(message_count) as max_messages,
          MIN(created_at) as oldest_conversation,
          MAX(updated_at) as latest_activity
        FROM short_term_memory
      `);
      return stmt.get();
    } catch (error) {
      logger.error(chalk.red('❌ Error getting stats:'), error);
      return null;
    }
  },

  // Clean up old conversations (older than specified days)
  cleanup: (daysOld = 30) => {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysOld);

      const stmt = db.prepare(`
        DELETE FROM short_term_memory
        WHERE updated_at < ?
      `);

      const result = stmt.run(cutoffDate.toISOString());
      logger.verbose(
        chalk.dim(
          `🧹 Cleaned up ${result.changes} old conversation(s) (older than ${daysOld} days)`,
        ),
      );
      return result;
    } catch (error) {
      logger.error(chalk.red('❌ Error during cleanup:'), error);
      throw error;
    }
  },

  // Close database connection
  close: () => {
    try {
      db.close();
      logger.verbose(chalk.dim('🔒 Database connection closed'));
    } catch (error) {
      logger.error(chalk.red('❌ Error closing database:'), error);
    }
  },

  // Health check
  healthCheck: () => {
    try {
      const result = db.prepare('SELECT 1 as health').get();
      return result.health === 1;
    } catch (error) {
      logger.error(chalk.red('❌ Database health check failed:'), error);
      return false;
    }
  },
};

// Graceful shutdown
process.on('exit', () => {
  memoryOperations.close();
});

process.on('SIGINT', () => {
  memoryOperations.close();
  process.exit(0);
});

process.on('SIGTERM', () => {
  memoryOperations.close();
  process.exit(0);
});

export { db };
