import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../services/api.js';
import { connect, disconnect } from '../services/socket.js';
import { useRoomStore } from '../store/roomStore.js';

export function useIncidentRoom(incidentId) {
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState('');
  const [socketConnected, setSocketConnected] = useState(false);
  const [hasOlderEvents, setHasOlderEvents] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);
  const nextCursor = useRef(null);
  const incident = useRoomStore((state) => state.incident);
  const taskMap = useRoomStore((state) => state.tasks);
  const tasks = useMemo(() => Object.values(taskMap), [taskMap]);
  const events = useRoomStore((state) => state.events);
  const onlineUserIds = useRoomStore((state) => state.onlineUserIds);

  useEffect(() => {
    let active = true;
    let socket;
    let joined = false;
    setLoading(true);
    setLoadingOlder(false);
    setError('');
    setSocketConnected(false);
    setHasOlderEvents(false);
    nextCursor.current = null;
    useRoomStore.getState().reset();

    const applyRoomSnapshot = (result) => {
      if (!active) return;
      useRoomStore.getState().setIncident(result.incident);
      useRoomStore.getState().setTasks(result.tasks);
      useRoomStore.getState().mergeEvents(result.events.events);
      nextCursor.current = result.events.nextCursor;
      setHasOlderEvents(Boolean(result.events.nextCursor));
    };

    const joinRoom = () => {
      if (!active || joined) return;
      const newestEventId = useRoomStore.getState().events[0]?._id;
      socket.emit('incident:join', {
        incidentId,
        ...(newestEventId ? { afterEventId: newestEventId } : {})
      }, (response) => {
        if (!active) return;
        if (!response?.ok) {
          setError(response?.error || 'Unable to join this incident room.');
          return;
        }
        joined = true;
        useRoomStore.getState().setOnlineMembers(response.onlineMembers || []);
        useRoomStore.getState().mergeEvents(response.missedEvents || []);
      });
    };

    const loadRoom = async () => {
      try {
        const [incidentResult, tasksResult, eventsResult] = await Promise.all([
          api.get(`incidents/${incidentId}`),
          api.get(`incidents/${incidentId}/tasks`),
          api.get(`incidents/${incidentId}/events`)
        ]);
        if (!active) return;
        applyRoomSnapshot({
          incident: incidentResult.incident,
          tasks: tasksResult.tasks,
          events: eventsResult
        });

        socket = connect({ defer: true });
        const onConnect = () => {
          if (!active) return;
          setSocketConnected(true);
          setError('');
          joined = false;
          joinRoom();
        };
        const onDisconnect = () => {
          if (!active) return;
          setSocketConnected(false);
          joined = false;
        };
        const onConnectError = (socketError) => {
          if (active) setError(socketError.message || 'Socket connection failed.');
        };
        const onTaskCreated = (payload) => useRoomStore.getState().applyTaskCreated(payload);
        const onTaskUpdated = (payload) => useRoomStore.getState().applyTaskUpdated(payload);
        const onTaskArchived = (payload) => useRoomStore.getState().applyTaskArchived(payload);
        const onEventCreated = (payload) => {
          useRoomStore.getState().applyEventCreated(payload);
          const type = payload?.event?.type;
          if (['incident.status_changed', 'member.added', 'member.removed'].includes(type)) {
            api.get(`incidents/${incidentId}`)
              .then((result) => {
                if (active) useRoomStore.getState().setIncident(result.incident);
              })
              .catch((requestError) => {
                if (active) setError(requestError.message);
              });
          }
        };
        const onPresenceChanged = (payload) => useRoomStore.getState().applyPresenceChanged(payload);

        socket.on('connect', onConnect);
        socket.on('disconnect', onDisconnect);
        socket.on('connect_error', onConnectError);
        socket.on('task:created', onTaskCreated);
        socket.on('task:updated', onTaskUpdated);
        socket.on('task:archived', onTaskArchived);
        socket.on('event:created', onEventCreated);
        socket.on('presence:changed', onPresenceChanged);

        socket.connect();
        if (socket.connected) onConnect();

        cleanupSocket = () => {
          socket.off('connect', onConnect);
          socket.off('disconnect', onDisconnect);
          socket.off('connect_error', onConnectError);
          socket.off('task:created', onTaskCreated);
          socket.off('task:updated', onTaskUpdated);
          socket.off('task:archived', onTaskArchived);
          socket.off('event:created', onEventCreated);
          socket.off('presence:changed', onPresenceChanged);
          if (socket.connected) {
            socket.emit('incident:leave', { incidentId });
          }
          disconnect();
        };
      } catch (requestError) {
        if (active) setError(requestError.message);
      } finally {
        if (active) setLoading(false);
      }
    };

    let cleanupSocket = () => {};
    loadRoom();

    return () => {
      active = false;
      cleanupSocket();
      useRoomStore.getState().reset();
    };
  }, [incidentId, reloadCount]);

  const loadOlderEvents = useCallback(async () => {
    if (!nextCursor.current || loadingOlder) return;
    setLoadingOlder(true);
    setError('');
    try {
      const result = await api.get(
        `incidents/${incidentId}/events?cursor=${encodeURIComponent(nextCursor.current)}`
      );
      useRoomStore.getState().mergeEvents(result.events);
      nextCursor.current = result.nextCursor;
      setHasOlderEvents(Boolean(result.nextCursor));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoadingOlder(false);
    }
  }, [incidentId, loadingOlder]);

  const retry = useCallback(() => setReloadCount((count) => count + 1), []);

  return {
    incident,
    tasks,
    events,
    onlineUserIds,
    loading,
    loadingOlder,
    hasOlderEvents,
    error,
    socketConnected,
    loadOlderEvents,
    retry
  };
}
