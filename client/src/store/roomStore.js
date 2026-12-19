import { create } from 'zustand';

function eventId(event) {
  return event?._id?.toString();
}

function orderEvents(events) {
  return [...events].sort((a, b) => eventId(b).localeCompare(eventId(a)));
}

function taskMap(tasks) {
  return Object.fromEntries(tasks.map((task) => [task._id, task]));
}

export const useRoomStore = create((set, get) => ({
  incident: null,
  tasks: {},
  events: [],
  onlineUserIds: [],

  reset: () => set({
    incident: null,
    tasks: {},
    events: [],
    onlineUserIds: []
  }),

  setIncident: (incident) => set({ incident }),

  setTasks: (tasks) => set({ tasks: taskMap(tasks) }),

  replaceTask: (task) => {
    if (!task?._id) return;
    const current = get().tasks[task._id];
    if (task.archivedAt) {
      get().removeTask(task._id, task.version);
      return;
    }
    if (current && current.version > task.version) return;
    set((state) => ({ tasks: { ...state.tasks, [task._id]: task } }));
  },

  removeTask: (taskId, version) => {
    const current = get().tasks[taskId];
    if (!current || current.version > version) return;
    set((state) => {
      const tasks = { ...state.tasks };
      delete tasks[taskId];
      return { tasks };
    });
  },

  applyTaskCreated: ({ task }) => {
    if (!task?._id) return;
    const current = get().tasks[task._id];
    if (current && current.version >= task.version) return;
    set((state) => ({ tasks: { ...state.tasks, [task._id]: task } }));
  },

  applyTaskUpdated: ({ task }) => {
    if (!task?._id) return;
    const current = get().tasks[task._id];
    if (current && current.version >= task.version) return;
    set((state) => ({ tasks: { ...state.tasks, [task._id]: task } }));
  },

  applyTaskArchived: ({ taskId, version }) => get().removeTask(taskId, version),

  mergeEvents: (events = []) => set((state) => {
    const byId = new Map(state.events.map((event) => [eventId(event), event]));
    for (const event of events) {
      if (eventId(event)) byId.set(eventId(event), event);
    }
    return { events: orderEvents([...byId.values()]) };
  }),

  applyEventCreated: ({ event }) => {
    if (event?._id) get().mergeEvents([event]);
  },

  setOnlineMembers: (onlineUserIds) => set({
    onlineUserIds: [...new Set(onlineUserIds.map(String))]
  }),

  applyPresenceChanged: ({ userId, online }) => set((state) => {
    const current = new Set(state.onlineUserIds);
    if (online) current.add(String(userId));
    else current.delete(String(userId));
    return { onlineUserIds: [...current] };
  })
}));
