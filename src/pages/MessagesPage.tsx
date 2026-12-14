import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MessageSquare, Send } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { portalService } from '../services/portalService';
import { MessageThread, ThreadMessage } from '../types/models';
import { formatDateTime, timeAgo } from '../utils/dateUtils';

export function MessagesPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [threads, setThreads] = useState<MessageThread[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(searchParams.get('thread'));
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [replyText, setReplyText] = useState('');

  const loadThreads = async () => {
    if (!user) return;
    const list = await portalService.listThreadsForUser(user.uid);
    setThreads(list);
    if (!selectedId && list.length > 0) {
      setSelectedId(list[0].id);
    }
  };

  useEffect(() => {
    loadThreads();
  }, [user?.uid]);

  useEffect(() => {
    async function loadMsgs() {
      if (!user || !selectedId) {
        setMessages([]);
        return;
      }
      const list = await portalService.listMessagesForThread(selectedId, user.uid);
      setMessages(list);
    }
    loadMsgs();
  }, [selectedId, user?.uid]);

  const activeThread = threads.find((t) => t.id === selectedId) || null;

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeThread || !replyText.trim()) return;
    await portalService.replyToThread(user, activeThread.id, replyText);
    setReplyText('');
    const list = await portalService.listMessagesForThread(activeThread.id, user.uid);
    setMessages(list);
    await loadThreads();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
          In-Portal Messages
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Communicate safely with finders and owners without sharing personal email addresses.
        </p>
      </div>

      {threads.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center">
          <MessageSquare className="h-10 w-10 text-slate-400 mx-auto mb-2" />
          <p className="font-semibold">No messages yet</p>
          <p className="text-sm text-slate-500 mt-1">
            Open any lost or found post to start a conversation.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 min-h-[420px]">
          {/* Thread List */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
            {threads.map((t) => {
              const otherName =
                Object.entries(t.participantNames).find(([uid]) => uid !== user?.uid)?.[1] ||
                'Campus Member';
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(t.id);
                    setSearchParams({ thread: t.id });
                  }}
                  className={`w-full text-left p-4 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition ${
                    selectedId === t.id ? 'bg-navy-50/70 dark:bg-navy-900/40' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm truncate">{otherName}</span>
                    <span className="text-[11px] text-slate-400">{timeAgo(t.lastMessageAt)}</span>
                  </div>
                  <p className="text-xs font-medium text-navy-700 dark:text-navy-300 truncate mt-0.5">
                    {t.postTitle}
                  </p>
                  <p className="text-xs text-slate-500 truncate mt-1">{t.lastMessage}</p>
                </button>
              );
            })}
          </div>

          {/* Active Chat */}
          <div className="md:col-span-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between overflow-hidden">
            {activeThread ? (
              <>
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/40">
                  <div>
                    <h2 className="font-bold text-sm">{activeThread.postTitle}</h2>
                    <Link
                      to={`/posts/${activeThread.postId}`}
                      className="text-xs text-navy-600 dark:text-navy-300 hover:underline"
                    >
                      View item post →
                    </Link>
                  </div>
                </div>

                <div className="flex-1 p-5 space-y-3 overflow-y-auto max-h-96">
                  {messages.map((m) => {
                    const isMine = m.senderUid === user?.uid;
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${
                            isMine
                              ? 'bg-navy-800 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          <p className="text-[11px] font-semibold opacity-75 mb-0.5">
                            {m.senderName}
                          </p>
                          <p>{m.body}</p>
                        </div>
                        <span className="text-[10px] text-slate-400 mt-1 px-1">
                          {formatDateTime(m.createdAt)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <form
                  onSubmit={handleReply}
                  className="p-4 border-t border-slate-200 dark:border-slate-800 flex gap-2"
                >
                  <input
                    type="text"
                    required
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Type a message..."
                    className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="touch-target inline-flex items-center gap-1.5 rounded-xl bg-navy-800 hover:bg-navy-700 text-white px-4 py-2 text-sm font-semibold"
                  >
                    <Send className="h-4 w-4" /> Send
                  </button>
                </form>
              </>
            ) : (
              <div className="p-10 text-center text-sm text-slate-500">
                Select a conversation to view messages.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
