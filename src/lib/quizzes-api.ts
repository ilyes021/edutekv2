import { api } from '@/lib/api';
import type { Quiz } from '@/features/edutek/store';

type ApiQuestion = {
  id: string;
  enonce: string;
  type: 'QCM' | 'VRAI_FAUX' | 'REPONSE_COURTE';
  options: string[];
  reponseCorrecte?: string;
};

type ApiQuiz = {
  id: string;
  titre: string;
  statut: string;
  dureeMinutes: number;
  dateLimite: string | null;
  cours: { id: number; intitule: string };
  questions: ApiQuestion[];
};

type QuizQuestion = Quiz['questions'][number];

export type CreateQuizInput = {
  titre: string;
  coursId: number;
  dureeMinutes: number;
  dateLimite: string;
};

export type QuizQuestionInput = Pick<QuizQuestion, 'text' | 'options' | 'correct' | 'type'>;

export type QuizAttemptResult = {
  score: number;
  correctAnswers: Record<string, string>;
};

function mapQuestion(question: ApiQuestion): QuizQuestion {
  return {
    id: question.id,
    text: question.enonce,
    options: question.options,
    correct: question.reponseCorrecte ?? '',
    type: question.type === 'VRAI_FAUX'
      ? 'Vrai/Faux'
      : question.type === 'REPONSE_COURTE'
        ? 'Réponse courte'
        : 'QCM',
  };
}

function mapQuiz(quiz: ApiQuiz): Quiz {
  return {
    id: quiz.id,
    title: quiz.titre,
    course: quiz.cours.intitule,
    minutes: quiz.dureeMinutes,
    date: quiz.dateLimite ?? '',
    published: quiz.statut === 'PUBLIE',
    questions: quiz.questions.map(mapQuestion),
  };
}

export async function fetchQuizzes(): Promise<Quiz[]> {
  const { quizzes } = await api<{ quizzes: ApiQuiz[] }>('/api/quiz');
  return quizzes.map(mapQuiz);
}

export async function createQuiz(input: CreateQuizInput): Promise<Quiz> {
  const { quiz } = await api<{ quiz: ApiQuiz }>('/api/quiz', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return mapQuiz(quiz);
}

export async function addQuizQuestion(quizId: string, input: QuizQuestionInput): Promise<QuizQuestion> {
  const type = input.type === 'Vrai/Faux'
    ? 'VRAI_FAUX'
    : input.type === 'Réponse courte'
      ? 'REPONSE_COURTE'
      : 'QCM';
  const { question } = await api<{ question: ApiQuestion }>(`/api/quiz/${quizId}/questions`, {
    method: 'POST',
    body: JSON.stringify({
      enonce: input.text,
      type,
      options: input.options,
      reponseCorrecte: input.correct,
    }),
  });
  return mapQuestion(question);
}

export async function setQuizPublished(quizId: string, published: boolean): Promise<Quiz> {
  const { quiz } = await api<{ quiz: ApiQuiz }>(`/api/quiz/${quizId}`, {
    method: 'PATCH',
    body: JSON.stringify({ publie: published }),
  });
  return mapQuiz(quiz);
}

export async function submitQuizAttempt(
  quizId: string,
  answers: Record<string, string>,
): Promise<QuizAttemptResult> {
  const { tentative, correction } = await api<{
    tentative: { noteSur20: number };
    correction: { questionId: string; reponseCorrecte: string }[];
  }>(`/api/quiz/${quizId}/tentatives`, {
    method: 'POST',
    body: JSON.stringify({ reponses: answers }),
  });

  return {
    score: tentative.noteSur20,
    correctAnswers: Object.fromEntries(
      correction.map(({ questionId, reponseCorrecte }) => [questionId, reponseCorrecte]),
    ),
  };
}
