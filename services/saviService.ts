import { supabase } from '@/lib/supabase';

export interface SaviToolTrace {
  tool: string;
  args: Record<string, unknown>;
  result: unknown;
}

export interface SaviReply {
  conversation_id: string;
  reply: string;
  tools: SaviToolTrace[];
}

export interface SaviMessage {
  id: string;
  role: 'user' | 'assistant' | 'tool' | 'system';
  content: string | null;
  tool_name: string | null;
  tool_arguments: unknown;
  tool_result: unknown;
  created_at: string;
}

export const saviService = {
  async sendMessage(message: string, conversationId: string | null = null): Promise<SaviReply> {
    const { data, error } = await supabase.functions.invoke('savi-chat', {
      body: { message, conversation_id: conversationId },
    });
    if (error) throw error;
    return data as SaviReply;
  },

  async listConversations(limit = 20) {
    const { data, error } = await supabase
      .from('savi_conversations')
      .select('id, title, last_message_at, created_at')
      .order('last_message_at', { ascending: false, nullsFirst: false })
      .limit(limit);
    if (error) throw error;
    return data ?? [];
  },

  async getMessages(conversationId: string): Promise<SaviMessage[]> {
    const { data, error } = await supabase
      .from('savi_messages')
      .select('id, role, content, tool_name, tool_arguments, tool_result, created_at')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true });
    if (error) throw error;
    return (data ?? []) as SaviMessage[];
  },
};
