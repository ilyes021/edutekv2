import { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, Clock3, Play, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageTitle, Field, Select, Status, ModalForm } from './ui';
import { useEduTek, type Quiz } from './store';
import { quizScore, type Role } from './domain';
import { toast } from 'sonner';
import { fetchCourses } from '@/lib/courses-api';
import { addQuizQuestion, createQuiz, setQuizPublished, submitQuizAttempt } from '@/lib/quizzes-api';

function defaultQuizDate(): string {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  date.setHours(10, 0, 0, 0);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function Quizzes({ role }: { role: Role }) {
  const s = useEduTek();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [minutes, setMinutes] = useState('15');
  const [date, setDate] = useState(defaultQuizDate);
  const [courseId, setCourseId] = useState('');
  const [availableCourses, setAvailableCourses] = useState<{ id: string; title: string }[]>([]);
  const [active, setActive] = useState<Quiz | null>(null);
  const [answers, setAnswers] = useState<string[]>([]);
  const [seconds, setSeconds] = useState(0);
  const [finished, setFinished] = useState(false);
  const [score, setScore] = useState<number | null>(null);
  const [correctAnswers, setCorrectAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [loadingCourses, setLoadingCourses] = useState(false);
  const [savingQuiz, setSavingQuiz] = useState(false);
  const [savingQuestion, setSavingQuestion] = useState(false);
  const [publishingQuizId, setPublishingQuizId] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [correct, setCorrect] = useState('');
  const [type, setType] = useState<'QCM' | 'Vrai/Faux' | 'Réponse courte'>('QCM');
  const [options, setOptions] = useState('');
  const [edit, setEdit] = useState<Quiz | null>(null);
  const autoSubmitted = useRef(false);

  async function openCreateForm() {
    setLoadingCourses(true);
    try {
      const courses = await fetchCourses();
      const firstCourse = courses[0];
      if (!firstCourse) {
        toast.error('Vous devez créer un cours avant de créer un quiz.');
        return;
      }
      setAvailableCourses(courses.map(({ id, title: courseTitle }) => ({ id, title: courseTitle })));
      setCourseId(firstCourse.id);
      setOpen(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Impossible de charger vos cours.');
    } finally {
      setLoadingCourses(false);
    }
  }

  async function createQuizFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!courseId) {
      toast.error('Sélectionnez un cours.');
      return;
    }

    setSavingQuiz(true);
    try {
      const quiz = await createQuiz({
        titre: title.trim(),
        coursId: Number(courseId),
        dureeMinutes: Number(minutes),
        dateLimite: date,
      });
      s.setQuizzes((previous) => [...previous, quiz]);
      setOpen(false);
      setTitle('');
      toast.success('Quiz enregistré en brouillon dans le backend.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Impossible de créer le quiz.');
    } finally {
      setSavingQuiz(false);
    }
  }

  async function addQuestionFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!edit) return;

    const questionOptions = type === 'Réponse courte'
      ? []
      : type === 'Vrai/Faux'
        ? ['Vrai', 'Faux']
        : options.split(';').map((option) => option.trim()).filter(Boolean);

    setSavingQuestion(true);
    try {
      const createdQuestion = await addQuizQuestion(edit.id, {
        text: question.trim(),
        correct: correct.trim(),
        type,
        options: questionOptions,
      });
      s.setQuizzes((previous) => previous.map((quiz) => quiz.id === edit.id
        ? { ...quiz, questions: [...quiz.questions, createdQuestion] }
        : quiz));
      setEdit(null);
      setQuestion('');
      setCorrect('');
      setOptions('');
      toast.success('Question enregistrée dans le backend.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Impossible d’ajouter la question.');
    } finally {
      setSavingQuestion(false);
    }
  }

  async function togglePublished(quiz: Quiz) {
    setPublishingQuizId(quiz.id);
    try {
      const updatedQuiz = await setQuizPublished(quiz.id, !quiz.published);
      s.setQuizzes((previous) => previous.map((item) => item.id === quiz.id ? updatedQuiz : item));
      toast.success(updatedQuiz.published ? 'Quiz publié.' : 'Quiz remis en brouillon.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Impossible de modifier le statut du quiz.');
    } finally {
      setPublishingQuizId(null);
    }
  }

  const submitQuiz = useCallback(async () => {
    if (!active || finished || submitting) return;

    if (role !== 'etudiant') {
      const localCorrections: Record<string, string> = {};
      active.questions.forEach((item) => {
        if (item.id) localCorrections[item.id] = item.correct;
      });
      setCorrectAnswers(localCorrections);
      setScore(quizScore(answers, active.questions.map((item) => item.correct)));
      setFinished(true);
      return;
    }

    if (active.questions.some((item) => !item.id)) {
      toast.error('Ce quiz ne vient pas du backend et ne peut pas être enregistré.');
      return;
    }

    const submittedAnswers: Record<string, string> = {};
    active.questions.forEach((item, index) => {
      if (item.id) submittedAnswers[item.id] = answers[index] ?? '';
    });

    setSubmitting(true);
    try {
      const result = await submitQuizAttempt(active.id, submittedAnswers);
      setScore(result.score);
      setCorrectAnswers(result.correctAnswers);
      setFinished(true);
      toast.success('Réponses enregistrées dans le backend.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Impossible d’enregistrer vos réponses.');
    } finally {
      setSubmitting(false);
    }
  }, [active, answers, finished, role, submitting]);

  useEffect(() => {
    if (!active || finished || role !== 'etudiant') return;
    if (seconds === 0) {
      if (!autoSubmitted.current) {
        autoSubmitted.current = true;
        void submitQuiz();
      }
      return;
    }
    const timer = setTimeout(() => setSeconds((value) => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [active, finished, role, seconds, submitQuiz]);

  function start(quiz: Quiz) {
    autoSubmitted.current = false;
    setActive(quiz);
    setAnswers([]);
    setSeconds(quiz.minutes * 60);
    setFinished(false);
    setScore(null);
    setCorrectAnswers({});
  }

  if (active) {
    return (
      <>
        <PageTitle
          title={active.title}
          subtitle={active.course}
          action={<Button variant="outline" onClick={() => setActive(null)}>Retour aux quiz</Button>}
        />
        <div className="mb-6 flex flex-wrap items-center gap-4">
          <Status tone={finished ? 'accent' : 'primary'}>
            {finished ? 'Terminé' : role === 'etudiant' ? 'En cours' : 'Aperçu enseignant'}
          </Status>
          <span className="flex items-center gap-2 text-sm">
            <Clock3 size={17} />
            {String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}
          </span>
          <span className="text-sm text-muted-foreground">{active.questions.length} questions</span>
        </div>
        {finished && (
          <div className="mb-7 rounded-lg bg-accent/40 p-6">
            <h2 className="text-xl font-semibold">Votre résultat</h2>
            <p className="mt-3 font-display text-4xl font-semibold">
              {score ?? 0} <span className="text-lg">/ 20</span>
            </p>
          </div>
        )}
        <div className="space-y-7">
          {active.questions.map((item, index) => (
            <section key={item.id ?? index} className="border-b pb-7">
              <p className="mb-3 text-xs text-primary">QUESTION {index + 1} · {item.type}</p>
              <h2 className="mb-4 text-lg font-semibold">{item.text}</h2>
              {item.options.length ? (
                <div className="grid max-w-lg gap-2">
                  {item.options.map((option) => (
                    <label
                      key={option}
                      className={`flex cursor-pointer items-center gap-3 rounded-md border p-3 text-sm ${answers[index] === option ? 'border-primary bg-primary/5' : ''}`}
                    >
                      <input
                        type="radio"
                        name={`q${index}`}
                        disabled={finished || submitting}
                        checked={answers[index] === option}
                        onChange={() => setAnswers((previous) => {
                          const next = [...previous];
                          next[index] = option;
                          return next;
                        })}
                      />
                      {option}
                    </label>
                  ))}
                </div>
              ) : (
                <Input
                  className="max-w-lg"
                  aria-label={`Réponse question ${index + 1}`}
                  value={answers[index] ?? ''}
                  disabled={finished || submitting}
                  onChange={(event) => setAnswers((previous) => {
                    const next = [...previous];
                    next[index] = event.target.value;
                    return next;
                  })}
                />
              )}
              {finished && (
                <p className={`mt-4 text-sm ${(correctAnswers[item.id ?? ''] ?? item.correct).toLowerCase() === answers[index]?.trim().toLowerCase() ? 'text-primary' : 'text-destructive'}`}>
                  Réponse correcte : {correctAnswers[item.id ?? ''] ?? item.correct}
                </p>
              )}
            </section>
          ))}
        </div>
        {!finished && (
          <Button className="mt-6" disabled={submitting} onClick={() => void submitQuiz()}>
            <Check />{submitting ? 'Enregistrement…' : 'Terminer et voir la correction'}
          </Button>
        )}
      </>
    );
  }

  return (
    <>
      <PageTitle
        title="Quiz & examens"
        subtitle="Évaluations du semestre · Questions, durée et résultats."
        action={role === 'enseignant' && (
          <Button disabled={loadingCourses} onClick={() => void openCreateForm()}>
            <Plus />{loadingCourses ? 'Chargement…' : 'Créer un quiz'}
          </Button>
        )}
      />
      <div className="grid gap-5 md:grid-cols-2">
        {s.quizzes.filter((quiz) => role === 'enseignant' || quiz.published).map((quiz) => (
          <article key={quiz.id} className="rounded-lg border p-6">
            <div className="mb-4 flex justify-between">
              <Status tone={quiz.published ? 'accent' : 'muted'}>{quiz.published ? 'Planifié' : 'Brouillon'}</Status>
              <span className="flex items-center gap-1 text-xs text-muted-foreground"><Clock3 size={14} />{quiz.minutes} min</span>
            </div>
            <h2 className="text-xl font-semibold">{quiz.title}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{quiz.course} · {quiz.questions.length} questions</p>
            <p className="mt-4 text-xs text-muted-foreground">{quiz.date ? new Date(quiz.date).toLocaleString('fr-FR') : 'Sans date limite'}</p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Button onClick={() => start(quiz)}><Play />{role === 'etudiant' ? 'Commencer' : 'Aperçu'}</Button>
              {role === 'enseignant' && (
                <>
                  <Button
                    variant="outline"
                    disabled={publishingQuizId === quiz.id}
                    onClick={() => void togglePublished(quiz)}
                  >
                    {quiz.published ? 'Dépublier' : 'Publier'}
                  </Button>
                  {!quiz.published && (
                    <Button variant="ghost" onClick={() => setEdit(quiz)}><Plus />Question</Button>
                  )}
                </>
              )}
            </div>
          </article>
        ))}
      </div>
      <ModalForm
        title="Créer un quiz"
        open={open}
        onClose={() => setOpen(false)}
        submit={savingQuiz ? 'Enregistrement…' : 'Créer le quiz'}
        onSubmit={createQuizFormSubmit}
      >
        <Field label="Titre"><Input required value={title} onChange={(event) => setTitle(event.target.value)} /></Field>
        <Field label="Cours">
          <select
            aria-label="Cours"
            className="h-10 rounded-md border bg-card px-3 text-sm"
            value={courseId}
            onChange={(event) => setCourseId(event.target.value)}
            required
          >
            {availableCourses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
          </select>
        </Field>
        <Field label="Durée (minutes)">
          <Input type="number" min={1} max={180} required value={minutes} onChange={(event) => setMinutes(event.target.value)} />
        </Field>
        <Field label="Date de l’évaluation">
          <Input type="datetime-local" required value={date} onChange={(event) => setDate(event.target.value)} />
        </Field>
      </ModalForm>
      <ModalForm
        title="Ajouter une question"
        open={!!edit}
        onClose={() => setEdit(null)}
        submit={savingQuestion ? 'Enregistrement…' : 'Ajouter la question'}
        onSubmit={addQuestionFormSubmit}
      >
        <Field label="Type">
          <Select
            label="Type de question"
            value={type}
            onChange={(value) => {
              if (value === 'QCM' || value === 'Vrai/Faux' || value === 'Réponse courte') setType(value);
            }}
            options={['QCM', 'Vrai/Faux', 'Réponse courte']}
          />
        </Field>
        <Field label="Question"><Input required value={question} onChange={(event) => setQuestion(event.target.value)} /></Field>
        {type === 'QCM' && (
          <Field label="Choix (séparés par ;)">
            <Input required value={options} onChange={(event) => setOptions(event.target.value)} />
          </Field>
        )}
        <Field label="Réponse correcte"><Input required value={correct} onChange={(event) => setCorrect(event.target.value)} /></Field>
      </ModalForm>
    </>
  );
}
