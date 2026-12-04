import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowDown, ArrowUp, Bell, CalendarDays, ChevronDown, Circle, FileText, Flame,
  FolderOpen, Link2, ListChecks, Plus, SlidersHorizontal, Tag, Timer, Trash2, X,
} from 'lucide-react';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Checkbox } from '@/components/Checkbox';
import { TextField } from '@/components/TextField';
import { RetryNotice } from '@/components/RetryNotice';
import { useLists } from '@/features/lists/useLists';
import { useTags } from '@/features/tags/useTags';
import { useTaskActions } from '@/features/tasks';
import { fr } from '@/i18n/fr';
import { setUnsavedChanges } from '@/lib/unsavedChanges';
import { EstimatedDurationField } from '@/features/tasks/EstimatedDurationField';
import type { TaskPriority, Subtask } from '@/types/models';

function localDateString(date: Date) {
  const year = date.getFullYear(); const month = `${date.getMonth() + 1}`.padStart(2, '0'); const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}
function safeWebHref(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch { return null; }
}

const priorityOptions: TaskPriority[] = [1, 2, 3, 4];
const focusableSelector = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function TaskFormPage() {
  const navigate = useNavigate();
  const { taskId } = useParams<{ taskId: string }>();
  const actions = useTaskActions();
  const getTask = actions.get;
  const listsState = useLists(); const lists = listsState.lists;
  const tagsState = useTags(); const tags = tagsState.tags;
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(localDateString(new Date()));
  const [time, setTime] = useState('09:30');
  const [reminderTime, setReminderTime] = useState('');
  const [priority, setPriority] = useState<TaskPriority>(3);
  const [listId, setListId] = useState('');
  const [minutes, setMinutes] = useState<number | null>(null);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [links, setLinks] = useState<string[]>([]);
  const [draftLink, setDraftLink] = useState('');
  const [linkError, setLinkError] = useState(false);
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [draftSubtask, setDraftSubtask] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [loadingTask, setLoadingTask] = useState(Boolean(taskId));
  const [mobileSheet, setMobileSheet] = useState(() => window.matchMedia('(max-width: 600px)').matches);
  const sheetRef = useRef<HTMLDivElement>(null);

  const closeForm = useCallback(() => {
    setUnsavedChanges(false);
    navigate(-1);
  }, [navigate]);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 600px)');
    const update = () => setMobileSheet(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!mobileSheet) return;
    const viewport = window.visualViewport;
    const updateViewport = () => {
      const root = sheetRef.current;
      if (!root) return;
      root.style.setProperty('--task-viewport-height', `${viewport?.height ?? window.innerHeight}px`);
      root.style.setProperty('--task-viewport-top', `${viewport?.offsetTop ?? 0}px`);
    };
    const rootContainsFocus = (focused: HTMLElement) => sheetRef.current?.contains(focused) === true && focused.matches('input, textarea, select');
    const resizeViewport = () => {
      updateViewport();
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && rootContainsFocus(focused)) {
        requestAnimationFrame(() => focused.scrollIntoView({ block: 'center', inline: 'nearest' }));
      }
    };
    updateViewport();
    viewport?.addEventListener('resize', resizeViewport);
    viewport?.addEventListener('scroll', updateViewport);
    window.addEventListener('resize', resizeViewport);
    return () => {
      viewport?.removeEventListener('resize', resizeViewport);
      viewport?.removeEventListener('scroll', updateViewport);
      window.removeEventListener('resize', resizeViewport);
    };
  }, [mobileSheet]);

  useEffect(() => {
    if (!mobileSheet) return;
    const dialog = sheetRef.current;
    if (!dialog) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeForm();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = [...dialog.querySelectorAll<HTMLElement>(focusableSelector)].filter((element) => element.getClientRects().length > 0);
      if (!focusable.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusable[0]; const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault(); last?.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault(); first?.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [closeForm, mobileSheet]);

  useEffect(() => {
    let active = true;
    if (!taskId) return () => undefined;
    void getTask(taskId).then((task) => {
      if (!active) return;
      setTitle(task.title); setDescription(task.description ?? ''); setDate(task.dueDate ? localDateString(task.dueDate) : '');
      setTime(task.startTime ?? ''); setPriority(task.priority); setListId(task.listId ?? '');
      setReminderTime(task.reminderAt ? `${`${task.reminderAt.getHours()}`.padStart(2, '0')}:${`${task.reminderAt.getMinutes()}`.padStart(2, '0')}` : '');
      setMinutes(task.estimatedMinutes ?? null); setSelectedTags(task.tags); setLinks(task.links); setSubtasks(task.subtasks); setLoadingTask(false);
    }).catch(() => { if (active) { setError(fr.data.errors.notFound); setLoadingTask(false); } });
    return () => { active = false; };
  }, [getTask, taskId]);
  useEffect(() => () => setUnsavedChanges(false), []);

  function makeDueDate(value: string) {
    if (!value) return null;
    const [year, month, day] = value.split('-').map(Number);
    return year && month && day ? new Date(year, month - 1, day, 0, 0, 0, 0) : null;
  }
  function makeReminderDate(dateValue: string, timeValue: string) {
    const due = makeDueDate(dateValue);
    if (!due || !timeValue) return null;
    const [hours, minutesValue] = timeValue.split(':').map(Number);
    due.setHours(hours ?? 0, minutesValue ?? 0, 0, 0);
    return due;
  }

  async function submit(again = false) {
    if (!title.trim() || submitting) { if (!title.trim()) setError(fr.taskForm.emptyTitle); return; }
    setError(null);
    setSubmitting(true);
    try {
      if (taskId) await actions.update(taskId, { title, description, priority, dueDate: makeDueDate(date), reminderAt: makeReminderDate(date, reminderTime), startTime: time || null, estimatedMinutes: minutes, listId: listId || null, tags: selectedTags, links, subtasks });
      else await actions.create({ title, description, priority, dueDate: makeDueDate(date), reminderAt: makeReminderDate(date, reminderTime), startTime: time || null, estimatedMinutes: minutes, listId: listId || null, tags: selectedTags, links, subtasks });
      if (!taskId) window.dispatchEvent(new Event('dayflow:task-created'));
      if (again) { setTitle(''); setDescription(''); setSubtasks([]); setDraftSubtask(''); setLinks([]); setDraftLink(''); setLinkError(false); setReminderTime(''); }
      else { setUnsavedChanges(false); navigate(-1); }
    } catch { setError(actions.errorMessage ?? fr.task.createError); }
    finally { setSubmitting(false); }
  }

  function addSubtask() {
    const text = draftSubtask.trim();
    if (!text) return;
    setSubtasks((items) => [...items, { id: crypto.randomUUID(), title: text, done: false }]); setDraftSubtask('');
  }
  function addLink() {
    const value = draftLink.trim();
    if (!value) return;
    const safeHref = safeWebHref(value);
    if (!safeHref) { setLinkError(true); return; }
    setLinks((items) => [...items, safeHref]); setDraftLink(''); setLinkError(false);
  }
  function quickDate(offset: number) {
    const next = new Date(); next.setDate(next.getDate() + offset); setDate(localDateString(next));
  }
  function priorityIcon(value: TaskPriority) {
    if (value === 1) return <Flame aria-hidden="true" size={17} />;
    if (value === 2) return <ArrowUp aria-hidden="true" size={17} />;
    if (value === 4) return <ArrowDown aria-hidden="true" size={17} />;
    return <Circle aria-hidden="true" size={17} />;
  }

  const weekendOffset = (6 - new Date().getDay() + 7) % 7;
  const quickDates = [[fr.taskForm.dateToday, 0], [fr.taskForm.dateTomorrow, 1], [fr.taskForm.dateWeekend, weekendOffset]] as const;

  if (loadingTask) {
    const loadingPage = <div aria-labelledby="task-form-title" aria-modal={mobileSheet ? true : undefined} className={`screen screen--task-form${mobileSheet ? ' task-sheet' : ''}`} ref={sheetRef} role={mobileSheet ? 'dialog' : undefined} tabIndex={mobileSheet ? -1 : undefined}>
      <header className="form-toolbar"><Button aria-label={fr.taskForm.closeForm} onClick={closeForm} variant="ghost"><X aria-hidden="true" size={20} /><span>{fr.task.cancel}</span></Button><h1 id="task-form-title">{fr.pages.editTask}</h1><span /></header>
      <div aria-live="polite" className="task-form task-form--loading" role="status">{fr.auth.loading}</div>
    </div>;
    return mobileSheet ? createPortal(loadingPage, document.body) : loadingPage;
  }

  const form = <div aria-labelledby="task-form-title" aria-modal={mobileSheet ? true : undefined} className={`screen screen--task-form${mobileSheet ? ' task-sheet' : ''}`} ref={sheetRef} role={mobileSheet ? 'dialog' : undefined} tabIndex={mobileSheet ? -1 : undefined}>
    <header className="form-toolbar">
      <Button aria-label={fr.taskForm.closeForm} disabled={submitting} onClick={closeForm} variant="ghost"><X aria-hidden="true" size={20} /><span>{fr.task.cancel}</span></Button>
      <h1 id="task-form-title">{taskId ? fr.pages.editTask : fr.pages.newTask}</h1>
      <Button aria-label={fr.task.save} className="form-save" disabled={submitting} loading={submitting} onClick={() => void submit()} variant="primary">✓</Button>
    </header>
    <form className="task-form" onChange={() => setUnsavedChanges(true)} onClickCapture={(event) => { if ((event.target as HTMLElement).closest('button, summary')) setUnsavedChanges(true); }} onFocusCapture={(event) => {
      const target = event.target;
      if (mobileSheet && target instanceof HTMLElement && target.matches('input, textarea, select')) requestAnimationFrame(() => target.scrollIntoView({ block: 'center', inline: 'nearest' }));
    }} onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <TextField autoFocus error={error ?? undefined} label={fr.task.title} onChange={(event) => setTitle(event.currentTarget.value)} placeholder={fr.taskForm.titlePlaceholder} value={title} />
      <section aria-labelledby="task-planning-title" className="task-form-section">
        <h2 id="task-planning-title"><CalendarDays aria-hidden="true" size={18} />{fr.taskForm.planning}</h2>
        <div className="form-two-col">
          <TextField label={fr.task.dueDate} onChange={(event) => setDate(event.currentTarget.value)} type="date" value={date} />
          <TextField label={fr.taskForm.time} onChange={(event) => setTime(event.currentTarget.value)} type="time" value={time} />
        </div>
        <div aria-label={fr.taskForm.dateLabel} className="quick-date-row" role="group">
          {quickDates.map(([label, offset]) => { const expected = new Date(); expected.setDate(expected.getDate() + offset); return <button aria-pressed={date === localDateString(expected)} className="filter-chip surface-raised" key={label} onClick={() => quickDate(offset)} type="button"><CalendarDays aria-hidden="true" size={16} />{label}</button>; })}
        </div>
      </section>
      <fieldset aria-label={fr.taskForm.priority} className="choice-field task-priority-field">
        <legend>{fr.task.priority}</legend>
        <div className="choice-row">
          {priorityOptions.map((value) => <button aria-pressed={priority === value} className={`priority-choice priority-choice--${value}`} key={value} onClick={() => setPriority(value)} type="button">{priorityIcon(value)}<span>{fr.priorities[value].label}</span></button>)}
        </div>
      </fieldset>

      <Card className="task-details">
        <h2 className="task-details__heading"><SlidersHorizontal aria-hidden="true" size={19} />{fr.taskForm.advanced}</h2>
        <details className="task-advanced-section" open={!mobileSheet}>
          <summary><FileText aria-hidden="true" size={18} /><span>{fr.taskForm.descriptionSection}</span><ChevronDown aria-hidden="true" className="accordion-chevron" size={18} /></summary>
          <label className="field"><span className="field__label">{fr.task.description}</span><textarea className="text-control text-control--area focus-ring" onChange={(event) => setDescription(event.currentTarget.value)} placeholder={fr.taskForm.descriptionSection} value={description} /></label>
        </details>
        <details className="task-advanced-section" open={!mobileSheet}>
          <summary><FolderOpen aria-hidden="true" size={18} /><span>{fr.taskForm.organization}</span><ChevronDown aria-hidden="true" className="accordion-chevron" size={18} /></summary>
          <div className="task-advanced-section__body">
            <label className="form-select"><span><FolderOpen aria-hidden="true" size={17} />{fr.taskForm.list}</span><select onChange={(event) => setListId(event.currentTarget.value)} value={listId}><option value="">{fr.task.unknownList}</option>{lists.map((list) => <option key={list.id} value={list.id}>{list.name}</option>)}</select><ChevronDown aria-hidden="true" size={16} /></label>
            {tags.length > 0 && <fieldset className="choice-field"><legend><Tag aria-hidden="true" size={17} />{fr.taskForm.tags}</legend><div className="choice-row">{tags.map((tag) => <button aria-pressed={selectedTags.includes(tag.id)} className="filter-chip surface-raised" key={tag.id} onClick={() => setSelectedTags((current) => current.includes(tag.id) ? current.filter((id) => id !== tag.id) : [...current, tag.id])} type="button">{tag.name}</button>)}</div></fieldset>}
          </div>
        </details>
        <details className="task-advanced-section" open={!mobileSheet}>
          <summary><ListChecks aria-hidden="true" size={18} /><span>{fr.taskForm.subtasksSection}</span><ChevronDown aria-hidden="true" className="accordion-chevron" size={18} /></summary>
          <fieldset className="choice-field task-subtasks-field"><legend>{fr.taskForm.subtasksCount(subtasks.filter((item) => item.done).length, subtasks.length)}</legend>
            {subtasks.map((subtask) => <div className="subtask-edit-row" key={subtask.id}><Checkbox checked={subtask.done} label={subtask.title} onCheckedChange={(done) => setSubtasks((items) => items.map((item) => item.id === subtask.id ? { ...item, done } : item))} /><span className={subtask.done ? 'is-done' : ''}>{subtask.title}</span><button aria-label={fr.taskForm.removeSubtask(subtask.title)} className="icon-button" onClick={() => setSubtasks((items) => items.filter((item) => item.id !== subtask.id))} type="button"><Trash2 aria-hidden="true" size={16} /></button></div>)}
            <div className="task-add-row-field"><label className="field__label" htmlFor="task-subtask-draft">{fr.taskForm.subtaskFieldLabel}</label><div className="add-subtask-row"><input id="task-subtask-draft" className="text-control" onChange={(event) => setDraftSubtask(event.currentTarget.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addSubtask(); } }} placeholder={fr.taskForm.subtaskPlaceholder} value={draftSubtask} /><Button aria-label={fr.taskForm.addSubtask} onClick={addSubtask} type="button"><Plus aria-hidden="true" size={17} /></Button></div></div>
          </fieldset>
        </details>
        <details className="task-advanced-section" open={!mobileSheet}>
          <summary><Link2 aria-hidden="true" size={18} /><span>{fr.taskForm.linksSection}</span><ChevronDown aria-hidden="true" className="accordion-chevron" size={18} /></summary>
          <div className="task-advanced-section__body">
            {links.map((link) => <div className="task-link-row" key={link}>{safeWebHref(link) ? <a href={safeWebHref(link) ?? undefined} rel="noreferrer" target="_blank">{link}</a> : <span>{link}</span>}<button aria-label={fr.taskForm.removeLink(link)} className="icon-button" onClick={() => setLinks((current) => current.filter((item) => item !== link))} type="button"><Trash2 aria-hidden="true" size={16} /></button></div>)}
            <div className="task-add-row-field"><label className="field__label" htmlFor="task-link-draft">{fr.taskForm.linkFieldLabel}</label><div className="add-subtask-row"><input id="task-link-draft" className="text-control" onChange={(event) => setDraftLink(event.currentTarget.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addLink(); } }} placeholder={fr.taskForm.linkPlaceholder} type="url" value={draftLink} /><Button aria-label={fr.taskForm.addLink} onClick={addLink} type="button"><Plus aria-hidden="true" size={17} /></Button></div></div>
            {linkError && <p className="form-error" role="alert">{fr.taskForm.invalidLink}</p>}
          </div>
        </details>
        <details className="task-advanced-section" open={!mobileSheet}>
          <summary><Timer aria-hidden="true" size={18} /><span>{fr.taskForm.estimate}</span><ChevronDown aria-hidden="true" className="accordion-chevron" size={18} /></summary>
          <EstimatedDurationField onChange={setMinutes} value={minutes} />
        </details>
        <details className="task-advanced-section" open={!mobileSheet}>
          <summary><Bell aria-hidden="true" size={18} /><span>{fr.taskForm.reminder}</span><ChevronDown aria-hidden="true" className="accordion-chevron" size={18} /></summary>
          <TextField disabled={!date} label={fr.taskForm.reminder} onChange={(event) => setReminderTime(event.currentTarget.value)} type="time" value={reminderTime} />
        </details>
      </Card>
      {error && <p className="inline-error" role="alert">{error}</p>}
      {listsState.errorMessage && <RetryNotice loading={listsState.loading} message={listsState.errorMessage} onRetry={listsState.retry} />}
      {tagsState.errorMessage && <RetryNotice loading={tagsState.loading} message={tagsState.errorMessage} onRetry={tagsState.retry} />}
    </form>
    <footer aria-label={fr.taskForm.formActions} className="form-actions">
      <Button className="form-submit" disabled={submitting} loading={submitting} onClick={() => void submit()} type="button" variant="primary">{mobileSheet ? fr.task.save : taskId ? fr.task.save : fr.task.add}</Button>
      <Button className="form-cancel" disabled={submitting} onClick={closeForm} type="button" variant="ghost">{fr.task.cancel}</Button>
      {!taskId && <Button className="form-add-another" disabled={submitting} loading={submitting} onClick={() => void submit(true)} type="button" variant="ghost"><Plus aria-hidden="true" size={17} />{fr.task.addAnother}</Button>}
    </footer>
  </div>;

  return mobileSheet ? createPortal(form, document.body) : form;
}
