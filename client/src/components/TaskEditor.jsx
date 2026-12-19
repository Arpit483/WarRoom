import { useState } from 'react';

function memberId(member) {
  return typeof member.userId === 'string' ? member.userId : member.userId?._id;
}

export default function TaskEditor({ task, members, onSave, onCancel, saving }) {
  const [values, setValues] = useState({
    title: task?.title || '',
    description: task?.description || '',
    assigneeId: task?.assigneeId || ''
  });
  const [error, setError] = useState('');

  function update(event) {
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (!values.title.trim()) {
      setError('Enter a task title.');
      return;
    }

    try {
      await onSave({
        title: values.title.trim(),
        description: values.description,
        assigneeId: values.assigneeId || null
      });
    } catch (saveError) {
      setError(saveError.message);
    }
  }

  return (
    <form className="task-editor" onSubmit={submit} noValidate>
      <label className="field">
        <span>Title</span>
        <input
          autoFocus
          maxLength={200}
          name="title"
          onChange={update}
          value={values.title}
          placeholder="What needs to be done?"
        />
      </label>
      <label className="field">
        <span>Description</span>
        <textarea
          maxLength={5000}
          name="description"
          onChange={update}
          rows={3}
          value={values.description}
          placeholder="Add context or next steps"
        />
      </label>
      <label className="field">
        <span>Assignee</span>
        <select name="assigneeId" onChange={update} value={values.assigneeId}>
          <option value="">Unassigned</option>
          {members.map((member) => {
            const id = memberId(member);
            const name = typeof member.userId === 'string' ? member.userId : member.userId?.name;
            return <option key={id} value={id}>{name || 'Incident member'}</option>;
          })}
        </select>
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="task-form-actions">
        <button className="button button-secondary" disabled={saving} onClick={onCancel} type="button">
          Cancel
        </button>
        <button className="button button-primary" disabled={saving} type="submit">
          {saving ? 'Saving…' : task ? 'Save task' : 'Add task'}
        </button>
      </div>
    </form>
  );
}
