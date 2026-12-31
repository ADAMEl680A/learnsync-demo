type Listener = (...args: any[]) => void;

class DemoSocket {
  connected = true;
  id = 'learnsync-browser-demo';
  private listeners = new Map<string, Set<Listener>>();

  on(event: string, listener: Listener) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)!.add(listener);
    return this;
  }

  off(event: string, listener?: Listener) {
    if (!listener) this.listeners.delete(event);
    else this.listeners.get(event)?.delete(listener);
    return this;
  }

  emit(event: string, ...args: any[]) {
    if (event === 'message:send') {
      const [payload, acknowledge] = args as [{ roomId: string; body: string }, Listener?];
      const sender = JSON.parse(localStorage.getItem('user') || '{}');
      const message = { id: `demo-${Date.now()}`, roomId: payload.roomId, senderId: sender.id, kind: 'TEXT', body: payload.body, createdAt: new Date().toISOString(), sender };
      const key = `learnsync-demo:${sender.id}:messages:${payload.roomId}`;
      let messages: any[] = [];
      try { messages = JSON.parse(localStorage.getItem(key) || '[]'); } catch { /* start with no messages */ }
      messages.push(message);
      localStorage.setItem(key, JSON.stringify(messages));
      acknowledge?.({ success: true, message });
      for (const listener of this.listeners.get('message:new') || []) listener(message);
      return this;
    }
    if (event === 'typing') {
      const sender = JSON.parse(localStorage.getItem('user') || '{}');
      for (const listener of this.listeners.get('typing') || []) listener({ userId: sender.id, isTyping: !!args[0]?.isTyping });
    }
    return this;
  }

  removeAllListeners() {
    this.listeners.clear();
    return this;
  }

  disconnect() {
    this.connected = false;
    return this;
  }
}

export const createDemoSocket = () => new DemoSocket();
