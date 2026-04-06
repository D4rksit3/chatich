import { useState, useEffect } from 'react';
import { useChat } from '../contexts/ChatContext';
import { useSocket } from '../contexts/SocketContext';
import ChatList from '../components/Chat/ChatList';
import ChatWindow from '../components/Chat/ChatWindow';
import CallModal from '../components/Call/CallModal';
import GroupCallModal from '../components/Call/GroupCallModal';
import clsx from 'clsx';

export default function ChatPage() {
  const { activeConversation, setActiveConversation } = useChat();
  const { socket } = useSocket();
  const [incomingCall, setIncomingCall] = useState(null);
  const [incomingGroupCall, setIncomingGroupCall] = useState(null);

  // Listener de llamadas entrantes a nivel de página (siempre activo)
  useEffect(() => {
    if (!socket) return;
    const handle = (data) => setIncomingCall(data);
    const handleGroup = (data) => setIncomingGroupCall(data);
    socket.on('call:incoming', handle);
    socket.on('call:group-incoming', handleGroup);
    return () => {
      socket.off('call:incoming', handle);
      socket.off('call:group-incoming', handleGroup);
    };
  }, [socket]);

  return (
    <div
      className="flex h-screen-safe overflow-hidden bg-gray-100 dark:bg-gray-900"
      style={{
        paddingLeft: 'env(safe-area-inset-left, 0px)',
        paddingRight: 'env(safe-area-inset-right, 0px)',
      }}
    >
      {/* Sidebar */}
      <div className={clsx(
        'w-full md:w-[380px] lg:w-[420px] flex-shrink-0',
        activeConversation ? 'hidden md:block' : 'block'
      )}>
        <ChatList />
      </div>

      {/* Ventana de chat */}
      <div className={clsx(
        'flex-1 min-w-0 flex flex-col overflow-hidden',
        !activeConversation ? 'hidden md:flex' : 'flex'
      )}>
        <ChatWindow onBack={() => setActiveConversation(null)} />
      </div>

      {/* Modal de llamada 1:1 entrante */}
      {incomingCall && (
        <CallModal
          incomingCall={incomingCall}
          callState={null}
          onEnd={() => setIncomingCall(null)}
        />
      )}

      {/* Modal de llamada grupal entrante */}
      {incomingGroupCall && (
        <GroupCallModal
          incomingGroupCall={incomingGroupCall}
          onEnd={() => setIncomingGroupCall(null)}
        />
      )}
    </div>
  );
}
