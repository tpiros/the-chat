import chalk from 'chalk';
import { logger } from '../utils/logger.js';
import { ConversationListDisplay } from './conversationListDisplay.js';
import { MemorySearchDisplay } from './memorySearchDisplay.js';
import { StatisticsDisplay } from './statisticsDisplay.js';
import { SessionInfo } from './sessionInfo.js';
import { WelcomeDisplay } from './welcomeDisplay.js';
import { memoryOperations } from '../memory/shortTermMemoryStore.js';

export class CommandHandler {
  constructor(manager, cli) {
    this.manager = manager;
    this.cli = cli;
    this.memoryOperations = memoryOperations;
    this.conversationListDisplay = new ConversationListDisplay();
    this.memorySearchDisplay = new MemorySearchDisplay();
    this.statisticsDisplay = new StatisticsDisplay();
    this.sessionInfo = new SessionInfo();
    this.welcomeDisplay = new WelcomeDisplay();
  }

  /**
   * Handle command input - returns true if it was a command, false otherwise
   */
  async handleCommand(input, conversationId) {
    const command = input.toLowerCase();

    if (command === 'new') {
      this.cli.startNewConversation();
      return true;
    }

    if (command.startsWith('delete ')) {
      const identifier = input.slice(7).trim();
      await this.deleteConversation(identifier);
      return true;
    }

    if (command === 'list') {
      this.showConversationList();
      return true;
    }

    if (command.startsWith('load ')) {
      const identifier = input.slice(5).trim();
      await this.loadConversation(identifier);
      return true;
    }

    if (command === 'summary') {
      this.showCurrentSummary(conversationId);
      return true;
    }

    if (command.startsWith('memories ')) {
      const query = input.slice(9).trim();
      await this.searchLongTermMemories(query);
      return true;
    }

    if (command === 'stats') {
      await this.showMemoryStats();
      return true;
    }

    if (command === 'extract') {
      await this.extractCurrentConversation(conversationId);
      return true;
    }

    if (command === 'info') {
      this.showSessionInfo(conversationId);
      return true;
    }

    if (command === 'help') {
      this.welcomeDisplay.show(this.cli.currentConversationTitle, conversationId);
      return true;
    }

    return false; // Not a command
  }

  /**
   * Show list of previous conversations
   */
  showConversationList() {
    const conversations = this.manager.getConversationList(15);
    this.conversationListDisplay.show(conversations, this.cli.conversationId);
  }

  /**
   * Delete a conversation
   */
  async deleteConversation(identifier) {
    if (!identifier) {
      logger.verbose(
        chalk.yellow(
          '⚠️  Please provide a conversation ID or list number. Usage: delete <id_or_number>',
        ),
      );
      return;
    }

    let matchingConv = null;

    // Check if identifier is a number (list position)
    const listNumber = parseInt(identifier);
    if (!isNaN(listNumber) && listNumber > 0) {
      const conversations = this.manager.getConversationList(100);
      if (listNumber <= conversations.length) {
        matchingConv = conversations[listNumber - 1];
        logger.verbose(chalk.dim(`🗑️ Deleting conversation #${listNumber}...`));
      } else {
        logger.verbose(
          chalk.red(
            `❌ List number ${listNumber} is out of range. Use "list" to see available conversations.`,
          ),
        );
        return;
      }
    } else {
      const conversations = this.manager.getConversationList(100);
      matchingConv = conversations.find(
        (conv) =>
          conv.conversation_id.startsWith(identifier) || conv.conversation_id === identifier,
      );
    }

    if (!matchingConv) {
      logger.verbose(chalk.red(`❌ No conversation found with identifier: ${identifier}`));
      logger.verbose(chalk.dim('💡 Use "list" to see available conversations'));
      return;
    }

    const fullConversationId = matchingConv.conversation_id;
    const shortId = fullConversationId.slice(0, 8);
    const isCurrentConversation = fullConversationId === this.cli.conversationId;

    // Show confirmation
    logger.verbose(chalk.yellow(`⚠️  About to delete conversation:`));
    logger.verbose(chalk.dim(`   ID: ${shortId}...`));
    logger.verbose(chalk.dim(`   Messages: ${matchingConv.message_count}`));
    logger.verbose(chalk.dim(`   Preview: ${matchingConv.preview}`));

    if (isCurrentConversation) {
      logger.verbose(chalk.yellow(`   ⚠️  This is your CURRENT conversation!`));
    }

    // In a real CLI, you'd want to ask for confirmation, but for now we'll proceed
    logger.verbose(chalk.dim('🗑️ Proceeding with deletion...'));

    try {
      // Delete from short-term memory (SQLite)
      const deleteResult = await this.manager.deleteConversation(fullConversationId);

      if (deleteResult.messages > 0 || deleteResult.summary > 0) {
        logger.verbose(chalk.green(`✅ Deleted conversation ${shortId}...`));
        logger.verbose(chalk.dim(`   📝 Removed ${deleteResult.messages} messages`));
        logger.verbose(chalk.dim(`   📋 Removed ${deleteResult.summary} summary record(s)`));

        // Clear session if it's the current conversation
        if (isCurrentConversation) {
          this.manager.clearSession(fullConversationId);
          logger.verbose(chalk.dim(`   🧹 Cleared active session`));

          // Start a new conversation for the user
          this.cli.startNewConversation();
          logger.verbose(chalk.dim(`   🆕 Started new conversation automatically`));
        }

        // TODO: Optionally delete from long-term memory (Firestore) as well
        // This would require additional methods to find and delete related memories
        logger.verbose(chalk.yellow(`   ⚠️  Long-term memories (Firestore) were NOT deleted`));
        logger.verbose(chalk.dim(`   💡 Use "memories" command to search for related long-term data`));
      } else {
        logger.verbose(chalk.yellow(`⚠️  No data found to delete for conversation ${shortId}...`));
      }
    } catch (error) {
      logger.error(chalk.red('❌ Error deleting conversation:'), error.message);
    }
  }

  /**
   * Load a previous conversation
   */
  async loadConversation(identifier) {
    if (!identifier) {
      logger.verbose(
        chalk.yellow(
          '⚠️  Please provide a conversation ID or list number. Usage: load <id_or_number>',
        ),
      );
      return;
    }

    let matchingConv = null;

    // Check if identifier is a number (list position)
    const listNumber = parseInt(identifier);
    if (!isNaN(listNumber) && listNumber > 0) {
      const conversations = this.manager.getConversationList(100);
      if (listNumber <= conversations.length) {
        matchingConv = conversations[listNumber - 1];
        logger.verbose(chalk.dim(`📍 Loading conversation #${listNumber}...`));
      } else {
        logger.verbose(
          chalk.red(
            `❌ List number ${listNumber} is out of range. Use "list" to see available conversations.`,
          ),
        );
        return;
      }
    } else {
      const conversations = this.manager.getConversationList(100);
      matchingConv = conversations.find(
        (conv) =>
          conv.conversation_id.startsWith(identifier) || conv.conversation_id === identifier,
      );
    }

    if (!matchingConv) {
      logger.verbose(chalk.red(`❌ No conversation found with identifier: ${identifier}`));
      logger.verbose(chalk.dim('💡 Use "list" to see available conversations'));
      return;
    }

    const fullConversationId = matchingConv.conversation_id;

    // Show loading indicator
    process.stdout.write(chalk.dim('📂 Loading conversation...'));

    try {
      const result = await this.manager.loadConversation(fullConversationId);

      // Clear loading indicator
      process.stdout.clearLine();
      process.stdout.cursorTo(0);

      if (result.success) {
        this.cli.switchToConversation(fullConversationId);

        logger.info(chalk.bold.green('✅ Conversation loaded successfully!'));
        logger.verbose(chalk.dim(`📋 Conversation ID: ${fullConversationId.slice(0, 8)}...`));
        logger.verbose(chalk.dim(`📊 Message count: ${result.messageCount}`));
        logger.verbose(
          chalk.dim(`📅 Last activity: ${new Date(result.lastActivity).toLocaleString()}`),
        );

        // Handle the case where summary might be null (active conversations without summaries)
        if (result.summary) {
          const preview = result.summary.slice(0, 100);
          logger.verbose(`💬 Context: ${preview}${result.summary.length > 100 ? '...' : ''}`);
        } else {
          logger.verbose(chalk.dim(`💬 Active conversation (no summary yet)`));
        }

        logger.verbose('─'.repeat(60));
        logger.verbose(chalk.bold.cyan('🎯 You can now continue this conversation!'));
      } else {
        logger.verbose(chalk.red(`❌ Failed to load conversation: ${result.message}`));
      }
    } catch (error) {
      process.stdout.clearLine();
      process.stdout.cursorTo(0);
      logger.error(chalk.red('❌ Error loading conversation:'), error.message);
    }
  }

  /**
   * Show current conversation summary
   */
  showCurrentSummary(conversationId) {
    logger.verbose(chalk.bold.blue('\n📄 Current Conversation Summary:'));
    logger.verbose('─'.repeat(60));

    // Get the actual summary from the database
    const memory = this.memoryOperations.getSummary(conversationId);

    // Also get current session info for accurate message counting
    const sessionInfo = this.manager.getSessionInfo(conversationId);
    const actualMessageCount = sessionInfo?.messageCount || 0;

    if (!memory || !memory.summary) {
      logger.verbose(chalk.dim('📭 No summary available yet.'));
      logger.verbose(chalk.dim('💡 Summaries are created after every 5 messages.'));

      if (actualMessageCount > 0) {
        const messagesUntilSummary = 5 - (actualMessageCount % 5);
        logger.verbose(chalk.dim(`🔢 Current message count: ${actualMessageCount}`));
        if (actualMessageCount < 5) {
          logger.verbose(chalk.dim(`⏳ ${messagesUntilSummary} more messages until first summary`));
        } else {
          logger.verbose(chalk.dim(`⏳ Next summary update in ${messagesUntilSummary} messages`));
        }
      }
    } else {
      logger.verbose(chalk.dim(`📋 Conversation ID: ${conversationId.slice(0, 8)}...`));
      logger.verbose(chalk.dim(`📊 Messages processed: ${memory.message_count}`));
      logger.verbose(chalk.dim(`📊 Current session messages: ${actualMessageCount}`));
      logger.verbose(chalk.dim(`📅 Last updated: ${new Date(memory.updated_at).toLocaleString()}`));
      logger.verbose('');
      logger.verbose(chalk.bold.white('💬 Summary:'));
      logger.verbose('─'.repeat(40));
      logger.verbose(memory.summary);
      logger.verbose('─'.repeat(40));

      if (actualMessageCount > memory.message_count) {
        const nextSummaryIn = 5 - ((actualMessageCount - memory.message_count) % 5);
        logger.verbose(chalk.dim(`⏳ Next summary update in ${nextSummaryIn} messages`));
      } else {
        logger.verbose(chalk.dim(`✅ Summary is up to date`));
      }
    }
  }

  /**
   * Search long-term memories
   */
  async searchLongTermMemories(query) {
    if (!query) {
      logger.verbose(chalk.yellow('⚠️  Please provide a search query. Usage: memories <query>'));
      return;
    }

    logger.verbose(chalk.bold.blue(`\n🧠 Searching long-term memories for: "${query}"`));
    logger.verbose('─'.repeat(60));

    process.stdout.write(chalk.dim('🔍 Searching...'));

    try {
      const context = await this.manager.searchLongTermMemories(query);
      process.stdout.clearLine();
      process.stdout.cursorTo(0);

      this.memorySearchDisplay.show(context, query);
    } catch (error) {
      process.stdout.clearLine();
      process.stdout.cursorTo(0);
      logger.error(chalk.red('❌ Error searching memories:'), error.message);
    }
  }

  /**
   * Show memory statistics
   */
  async showMemoryStats() {
    logger.verbose(chalk.bold.blue('\n📊 Memory Statistics:'));
    logger.verbose('─'.repeat(50));

    process.stdout.write(chalk.dim('📈 Loading statistics...'));

    try {
      const [shortTermStats, longTermStats] = await Promise.all([
        this.getShortTermStats(),
        this.manager.getLongTermMemoryStats(),
      ]);

      process.stdout.clearLine();
      process.stdout.cursorTo(0);

      this.statisticsDisplay.show(shortTermStats, longTermStats);
    } catch (error) {
      process.stdout.clearLine();
      process.stdout.cursorTo(0);
      logger.error(chalk.red('❌ Error getting statistics:'), error.message);
    }
  }

  /**
   * Extract critical information from current conversation
   */
  async extractCurrentConversation(conversationId) {
    logger.verbose(
      chalk.bold.blue('\n🔍 Extracting critical information from current conversation...'),
    );

    try {
      const recentMessages = this.memoryOperations.getRecentMessages(conversationId, 0);

      if (recentMessages.length === 0) {
        logger.verbose(chalk.dim('📭 No messages in current conversation to extract from.'));
        return;
      }

      logger.verbose(chalk.dim(`📝 Analyzing ${recentMessages.length} messages...`));

      const criticalInfo = await this.manager.extractCriticalInformation(recentMessages);

      if (criticalInfo && criticalInfo.length > 0) {
        await this.manager.storeCriticalInformation(criticalInfo, conversationId);

        logger.verbose(
          chalk.bold.green(`✅ Extracted and stored ${criticalInfo.length} critical facts:`),
        );
        criticalInfo.forEach((fact, index) => {
          logger.verbose(`  ${index + 1}. ${chalk.green(`[${fact.category}]`)} ${fact.fact}`);
          logger.verbose(
            chalk.dim(`     📊 Importance: ${fact.importance}, Confidence: ${fact.confidence}`),
          );
        });
      } else {
        logger.verbose(chalk.dim('📭 No critical information found in current conversation.'));
      }
    } catch (error) {
      logger.error(chalk.red('❌ Error extracting information:'), error.message);
    }
  }

  /**
   * Show session information
   */
  showSessionInfo(conversationId) {
    const info = this.manager.getSessionInfo(conversationId);
    const conversations = this.manager.getConversationList(1);

    this.sessionInfo.show(conversationId, this.cli.currentConversationTitle, info, conversations);
  }

  /**
   * Get short-term memory statistics
   */
  async getShortTermStats() {
    try {
      const conversations = this.manager.getConversationList(100);
      const currentSession = this.manager.getSessionInfo(this.cli.conversationId);

      let totalMessages = 0;
      conversations.forEach((conv) => {
        totalMessages += conv.message_count || 0;
      });

      return {
        conversations: conversations.length,
        messages: totalMessages,
        currentMessages: currentSession?.messageCount || 0,
      };
    } catch (error) {
      return { conversations: 0, messages: 0, currentMessages: 0 };
    }
  }
}
