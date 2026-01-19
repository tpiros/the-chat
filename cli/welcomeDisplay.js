import chalk from 'chalk';

export class WelcomeDisplay {
  /**
   * Show welcome message and help
   */
  show(currentConversationTitle, conversationId) {
    console.log(chalk.bold.magenta('🤖 AI Chat CLI with Conversation Memory'));
    console.log('─'.repeat(60));
    console.log(chalk.bold.white('Commands:'));
    console.log(chalk.cyan('  📝 Type normally to chat'));
    console.log(chalk.cyan('  📋 "list" - Show previous conversations'));
    console.log(chalk.cyan('  🗑️  "delete <id>" - Delete a conversation'));
    console.log(chalk.cyan('  📂 "load <id>" - Load a previous conversation'));
    console.log(chalk.cyan('  🆕 "new" - Start new conversation'));
    console.log(chalk.cyan('  📄 "summary" - Show current conversation summary'));
    console.log(chalk.cyan('  🧠 "memories <query>" - Search long-term memories'));
    console.log(chalk.cyan('  🔍 "extract" - Extract critical info from current conversation'));
    console.log(chalk.cyan('  📊 "stats" - Show memory statistics'));
    console.log(chalk.cyan('  ℹ️  "info" - Show current session info'));
    console.log(chalk.cyan('  ❌ "exit" - Quit application'));
    console.log('─'.repeat(60));
    console.log(chalk.bold.white(`📋 Current: ${currentConversationTitle}`));
    console.log(chalk.dim(`🆔 ID: ${conversationId.slice(0, 8)}...`));
    console.log('─'.repeat(60));
  }
}
