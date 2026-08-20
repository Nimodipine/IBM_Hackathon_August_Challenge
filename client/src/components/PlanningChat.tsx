import { useEffect, useRef, useState } from 'react';
import { useSpaceStore } from '../store/useSpaceStore';
import { sendChatMessage } from '../api/watsonxClient';

export default function PlanningChat() {
  const digest     = useSpaceStore((s) => s.digest);
  const aiMessages = useSpaceStore((s) => s.aiMessages);
  const addAiMessage = useSpaceStore((s) => s.addAiMessage);

  const [input,     setInput]     = useState('');
  const [sending,   setSending]   = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const messagesRef = useRef<HTMLDivElement>(null);

  // Scroll the message list itself — scrollIntoView would drag the whole page
  useEffect(() => {
    const el = messagesRef.current;
    if (!collapsed && el) el.scrollTop = el.scrollHeight;
  }, [aiMessages, sending, collapsed]);

  async function handleSend() {
    const text = input.trim();
    if (!text || sending) return;
    const userMsg = { role: 'user' as const, content: text };
    addAiMessage(userMsg);
    setInput('');
    setSending(true);
    try {
      const response = await sendChatMessage(digest, [...aiMessages, userMsg]);
      addAiMessage({ role: 'assistant', content: response });
    } catch {
      addAiMessage({
        role: 'assistant',
        content: "Sorry, I couldn't get a response. Please try again.",
      });
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') handleSend();
  }

  return (
    <div className={`chat-float${collapsed ? ' chat-float--collapsed' : ''}`}>
      {/* ── Header / toggle ─── */}
      <button className="chat-float-header" onClick={() => setCollapsed((v) => !v)}>
        <span className="chat-float-title">
          <span className="chat-float-status" />
          AI Assistant
        </span>
        <span className="chat-float-toggle">{collapsed ? '▲' : '▼'}</span>
      </button>

      {/* ── Body (hidden when collapsed) ─── */}
      {!collapsed && (
        <>
          <div className="chat-float-messages" ref={messagesRef}>
            {aiMessages.length === 0 && (
              <p className="chat-float-placeholder">
                Ask me about upcoming space events…
              </p>
            )}
            {aiMessages.map((msg, i) => (
              <div
                key={i}
                className={`chat-bubble ${msg.role === 'user' ? 'chat-bubble--user' : 'chat-bubble--assistant'}`}
              >
                {msg.content}
              </div>
            ))}
            {sending && (
              <div className="chat-bubble chat-bubble--assistant chat-bubble--loading">
                Thinking…
              </div>
            )}
          </div>

          <div className="chat-float-input-row">
            <input
              className="chat-float-input"
              type="text"
              placeholder="Ask about space events…"
              value={input}
              disabled={sending}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
            />
            <button className="chat-float-send" onClick={handleSend} disabled={sending}>
              Send
            </button>
          </div>
        </>
      )}
    </div>
  );
}
