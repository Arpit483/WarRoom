import { useState } from 'react';
import { api } from '../services/api.js';
import { useRoomStore } from '../store/roomStore.js';
import StatusBadge from './StatusBadge.jsx';
import TaskEditor from './TaskEditor.jsx';

const columns = [
  { id: 'investigating', title: 'Investigating' },
  { id: 'mitigating', title: 'Mitigating' },
  { id: 'resolved', title: 'Resolved' }
];

function idOf(value) {
  return typeof value === 'string' ? value : value?._id;
}

function assigneeName(task, members) {
  if (!task.assigneeId) return 'Unassigned';
  const member = members.find((item) => idOf(item.userId) === idOf(task.assigneeId));
  return member?.userId?.name || 'Incident member';
}

export default function TaskBoard({ incidentId, tasks, members }) {
  const replaceTask = useRoomStore((state) => state.replaceTask);
  const removeTask = useRoomStore((state) => state.removeTask);
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [savingId, setSavingId] = useState('');
  const [messageById, setMessageById] = useState({});
  const [createError, setCreateError] = useState('');

  async function saveTask(task, changes) {
    setSavingId(task?._id || 'new');
    setCreateError('');
    if (task) {
      try {
        const result = await api.patch(`incidents/${incidentId}/tasks/${task._id}`, {
          version: task.version,
          ...changes
        });
        replaceTask(result.task);
        setEditingId(null);
        setMessageById((current) => ({ ...current, [task._id]: '' }));
      } catch (error) {
        if (error.status === 409 && error.data?.task) {
          replaceTask(error.data.task);
          setMessageById((current) => ({
            ...current,
            [task._id]: 'This task was changed by someone else.'
          }));
          throw new Error('This task was changed by someone else.');
        }
        throw error;
      } finally {
        setSavingId('');
      }
      return;
    }

    try {
      const result = await api.post(`incidents/${incidentId}/tasks`, changes);
      replaceTask(result.task);
      setCreating(false);
    } catch (error) {
      setCreateError(error.message);
      throw error;
    } finally {
      setSavingId('');
    }
  }

  async function moveTask(task, nextColumn) {
    const previousTask = task;
    replaceTask({ ...task, column: nextColumn });
    setMessageById((current) => ({ ...current, [task._id]: '' }));
    try {
      const result = await api.patch(`incidents/${incidentId}/tasks/${task._id}`, {
        version: task.version,
        column: nextColumn
      });
      replaceTask(result.task);
    } catch (error) {
      if (error.status === 409 && error.data?.task) {
        replaceTask(error.data.task);
        setMessageById((current) => ({
          ...current,
          [task._id]: 'This task was changed by someone else.'
        }));
      } else {
        replaceTask(previousTask);
        setMessageById((current) => ({
          ...current,
          [task._id]: error.message
        }));
      }
    }
  }

  async function archiveTask(task) {
    setSavingId(task._id);
    setMessageById((current) => ({ ...current, [task._id]: '' }));
    try {
      await api.delete(`incidents/${incidentId}/tasks/${task._id}`);
      removeTask(task._id, task.version + 1);
      setEditingId(null);
    } catch (error) {
      setMessageById((current) => ({ ...current, [task._id]: error.message }));
    } finally {
      setSavingId('');
    }
  }

  const sortedTasks = [...tasks].sort((a, b) => a.position - b.position);

  return (
    <section className="room-section">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Response workflow</p>
          <h2>Action board</h2>
        </div>
        <button
          className="button button-primary"
          onClick={() => {
            setCreating((value) => !value);
            setCreateError('');
          }}
          type="button"
        >
          {creating ? 'Close form' : '+ Add task'}
        </button>
      </div>

      {creating && (
        <div className="panel new-task-panel">
          <TaskEditor
            members={members}
            onCancel={() => setCreating(false)}
            onSave={(changes) => saveTask(null, changes)}
            saving={savingId === 'new'}
          />
          {createError && <p className="form-error" role="alert">{createError}</p>}
        </div>
      )}

      <div className="board-columns">
        {columns.map((column) => {
          const columnTasks = sortedTasks.filter((task) => task.column === column.id);
          return (
            <section className="board-column" key={column.id}>
              <div className="column-heading">
                <h3>{column.title}</h3>
                <span className="count-pill">{columnTasks.length}</span>
              </div>
              <div className="task-stack">
                {columnTasks.map((task) => (
                  <article className="task-card" key={task._id}>
                    {editingId === task._id ? (
                      <TaskEditor
                        members={members}
                        onCancel={() => setEditingId(null)}
                        onSave={(changes) => saveTask(task, changes)}
                        saving={savingId === task._id}
                        task={task}
                      />
                    ) : (
                      <>
                        <div className="task-card-title">
                          <h4>{task.title}</h4>
                          <button
                            aria-label={`Edit ${task.title}`}
                            className="icon-button"
                            onClick={() => setEditingId(task._id)}
                            type="button"
                          >
                            Edit
                          </button>
                        </div>
                        {task.description && <p className="task-description">{task.description}</p>}
                        <div className="task-card-meta">
                          <StatusBadge>{assigneeName(task, members)}</StatusBadge>
                          <span className="task-version">v{task.version}</span>
                        </div>
                        {messageById[task._id] && (
                          <p className="inline-error" role="alert">{messageById[task._id]}</p>
                        )}
                        <div className="task-actions">
                          {columns.filter((item) => item.id !== task.column).map((item) => (
                            <button
                              className="button button-secondary task-action-button"
                              disabled={savingId === task._id}
                              key={item.id}
                              onClick={() => moveTask(task, item.id)}
                              type="button"
                            >
                              Move to {item.title}
                            </button>
                          ))}
                          <button
                            className="button button-quiet task-action-button archive-button"
                            disabled={savingId === task._id}
                            onClick={() => archiveTask(task)}
                            type="button"
                          >
                            {savingId === task._id ? 'Saving…' : 'Archive'}
                          </button>
                        </div>
                      </>
                    )}
                  </article>
                ))}
                {columnTasks.length === 0 && (
                  <p className="column-empty">No tasks in this column.</p>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </section>
  );
}
