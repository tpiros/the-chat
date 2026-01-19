import chalk from 'chalk';
import { TimeFormatter } from '../utils/timeFormatter.js';

export class ConversationListDisplay {
  constructor() {
    this.timeFormatter = new TimeFormatter();
  }

  /**
   * Display conversation list
   */
  show(conversations, currentConversationId) {
    console.log(chalk.bold.blue('\n📋 Previous Conversations:'));
    console.log('─'.repeat(80));

    if (conversations.length === 0) {
      console.log(chalk.dim('📭 No previous conversations found.'));
      return;
    }

    conversations.forEach((conv, index) => {
      const isCurrentConversation = conv.conversation_id === currentConversationId;
      const marker = isCurrentConversation ? chalk.bold.yellow('👉') : '  ';
      const shortId = conv.conversation_id.slice(0, 8);
      const messageText = conv.message_count === 1 ? 'message' : 'messages';
      const relativeTime = this.timeFormatter.formatRelativeTime(conv.updated_at);

      const titleColor = isCurrentConversation ? chalk.bold.yellow : chalk.white;

      // Different styling for conversations with vs without summaries
      const statusIcon = conv.source === 'summary' ? '📝' : '💬';
      const statusText = conv.source === 'summary' ? '' : ' (active)';

      console.log(
        `${marker} ${titleColor(`${index + 1}. ${statusIcon} ID: ${shortId}...${statusText} (${conv.message_count} ${messageText})`)}`,
      );
      console.log(
        chalk.dim(`     📅 Last activity: ${conv.last_activity_local} (${relativeTime})`),
      );
      console.log(`     💬 Preview: ${conv.preview}`);

      if (index < conversations.length - 1) {
        console.log('');
      }
    });

    console.log('─'.repeat(80));
    console.log(chalk.dim('💡 Use "load <id>" to switch to a conversation (ID or list number)'));
    console.log(
      chalk.dim('📝 = Summarized conversation, 💬 = Active conversation (no summary yet)'),
    );
  }
}
