import readline from 'readline';
import { randomUUID as uuid } from 'node:crypto';
import chalk from 'chalk';
import ConversationManager from './conversationManager.js';
import { MarkdownFormatter } from './utils/markdownFormatter.js';
import { TimeFormatter } from './utils/timeFormatter.js';
import { CommandHandler } from './cli/commandHandler.js';
import { WelcomeDisplay } from './cli/welcomeDisplay.js';
import { SessionInfo } from './cli/sessionInfo.js';
import { logger } from './utils/logger.js';

class ChatCLI {
  constructor() {
    // Check for --verbose flag
    const verboseFlag = process.argv.includes('--verbose');
    logger.setVerbose(verboseFlag);

    if (verboseFlag) {
      logger.verbose(chalk.dim('🔊 Verbose mode enabled'));
    }

    this.manager = new ConversationManager();
    this.conversationId = uuid();
    this.currentConversationTitle = 'New Conversation';
    this.markdownFormatter = new MarkdownFormatter();
    this.timeFormatter = new TimeFormatter();
    this.commandHandler = new CommandHandler(this.manager, this);
    this.welcomeDisplay = new WelcomeDisplay();
    this.sessionInfo = new SessionInfo();

    // Create readline interface
    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    this.showWelcome();
  }

  /**
   * Show welcome message and help
   */
  showWelcome() {
    this.welcomeDisplay.show(this.currentConversationTitle, this.conversationId);
  }

  /**
   * Start the chat loop
   */
  async start() {
    this.promptUser();
  }

  /**
   * Prompt user for input
   */
  promptUser() {
    this.rl.question('\n🧑 You: ', async (input) => {
      await this.handleUserInput(input.trim());
    });
  }

  /**
   * Handle user input and get AI response
   */
  async handleUserInput(input) {
    // Handle special commands
    if (input.toLowerCase() === 'exit') {
      console.log(chalk.bold.green('\n👋 Goodbye!'));
      this.rl.close();
      return;
    }

    // Check if it's a command
    const isCommand = await this.commandHandler.handleCommand(input, this.conversationId);
    if (isCommand) {
      this.promptUser();
      return;
    }

    if (!input) {
      console.log(
        chalk.yellow('⚠️  Please enter a message or command. Type "help" for available commands.'),
      );
      this.promptUser();
      return;
    }

    try {
      // Show thinking indicator
      process.stdout.write(chalk.dim('🤔 Thinking...'));

      // Get AI response
      const result = await this.manager.handleMessage(input, this.conversationId);

      // Clear thinking indicator
      process.stdout.clearLine();
      process.stdout.cursorTo(0);

      // Display AI response with markdown formatting
      const formattedResponse = this.markdownFormatter.format(result.response);
      console.log(chalk.bold.cyan('🤖 AI: ') + formattedResponse);

      // Show message count and summarization status
      console.log(
        chalk.dim(
          `📊 Message ${result.messageCount}${result.summarized ? ' - 💾 Memory updated!' : ''}`,
        ),
      );

      if (result.summarized) {
        console.log(chalk.dim('🧹 Conversation history summarized and cleaned up'));
      }
    } catch (error) {
      // Clear thinking indicator
      process.stdout.clearLine();
      process.stdout.cursorTo(0);
      console.error(chalk.red('❌ Error:'), error.message);
    }

    // Continue the conversation
    this.promptUser();
  }

  /**
   * Start a new conversation
   */
  startNewConversation() {
    // Generate new conversation ID
    this.conversationId = uuid();
    this.currentConversationTitle = 'New Conversation';

    console.log(chalk.dim('\n🆕 Started new conversation'));
    console.log(chalk.dim(`📋 New Conversation ID: ${this.conversationId.slice(0, 8)}...`));
    console.log('─'.repeat(60));

    this.promptUser();
  }

  /**
   * Switch to a different conversation
   */
  switchToConversation(conversationId) {
    this.conversationId = conversationId;
    this.currentConversationTitle = `Loaded (${conversationId.slice(0, 8)}...)`;
  }

  /**
   * Close the CLI
   */
  close() {
    this.rl.close();
  }
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log(chalk.bold.green('\n👋 Received interrupt signal. Goodbye!'));
  process.exit(0);
});

// Start the CLI
const cli = new ChatCLI();
cli.start().catch(console.error);

export default ChatCLI;
