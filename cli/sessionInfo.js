import chalk from 'chalk';

export class SessionInfo {
  /**
   * Display session information
   */
  show(conversationId, currentConversationTitle, info, conversations) {
    console.log(chalk.bold.blue('\n📊 Session Information:'));
    console.log('─'.repeat(40));
    console.log(chalk.dim(`├─ Title: ${currentConversationTitle}`));
    console.log(chalk.dim(`├─ Conversation ID: ${conversationId.slice(0, 8)}...`));
    console.log(chalk.dim(`├─ Full ID: ${conversationId}`));
    console.log(chalk.dim(`├─ Message Count: ${info?.messageCount || 0}`));
    console.log(chalk.dim(`├─ Has Active Session: ${info?.hasSession || false}`));
    console.log(
      chalk.dim(
        `└─ Next Summary: ${info?.messageCount ? 5 - (info.messageCount % 5) : 5} messages`,
      ),
    );

    // Show database stats
    try {
      if (conversations.length > 0) {
        console.log(chalk.dim('\n💾 Database Info:'));
        console.log('─'.repeat(40));

        // Calculate basic stats from conversations list
        const totalConversations = conversations.length;
        let totalMessages = 0;
        let maxMessages = 0;

        conversations.forEach((conv) => {
          const msgCount = conv.message_count || 0;
          totalMessages += msgCount;
          if (msgCount > maxMessages) {
            maxMessages = msgCount;
          }
        });

        const avgMessages =
          totalConversations > 0 ? Math.round(totalMessages / totalConversations) : 0;

        console.log(chalk.dim(`├─ Total Conversations: ${totalConversations}`));
        console.log(chalk.dim(`├─ Average Messages: ${avgMessages}`));
        console.log(chalk.dim(`└─ Max Messages: ${maxMessages}`));
      }
    } catch (error) {
      // Ignore stats errors
      console.log(chalk.dim('\n💾 Database Info: Not available'));
    }
  }
}
