import { basicQuestions } from './basics'
import { dataQuestions } from './data'
import { designQuestions } from './design'
import { projectQuestions } from './project'
import type { InterviewTopic, InterviewTopicId, PracticeQuestion } from './types'

export type { AnswerPoint, FollowUp, InterviewTopic, InterviewTopicId, InterviewTurn, PracticeQuestion } from './types'

/**
 * 면접 연습의 주제. The questions are common ones for a new data engineer at a large company, written
 * for this game: never call them a real company's past questions.
 */
export const interviewTopics: InterviewTopic[] = [
  { id: 'project', name: '내 프로젝트', desc: '소개 · 기술을 고른 이유 · 어려웠던 문제', from: 'devil' },
  { id: 'sql', name: 'SQL', desc: '느린 쿼리 · JOIN · 트랜잭션', from: 'sungho' },
  { id: 'spark', name: 'Spark', desc: '셔플 · 데이터 쏠림 · Parquet', from: 'haneul' },
  { id: 'kafka', name: 'Kafka', desc: '중복 · 밀림 · 늦은 이벤트', from: 'jiyoon' },
  { id: 'pipeline', name: '파이프라인', desc: '다시 돌리기 · 품질 · 웨어하우스', from: 'jaehyun' },
  { id: 'cs', name: 'CS 기초', desc: '프로세스 · 네트워크 · 자료 구조 · 리눅스', from: 'taesik' },
  { id: 'design', name: '시스템 설계', desc: '짧은 주소 · 선착순 쿠폰 · 로그 파이프라인', from: 'devil' },
  { id: 'people', name: '인성', desc: '지원 동기 · 실패 · 갈등', from: 'eunbi' },
]
export const interviewTopicById = Object.fromEntries(interviewTopics.map((t) => [t.id, t])) as Record<
  InterviewTopicId,
  InterviewTopic
>

export const practiceQuestions: PracticeQuestion[] = [
  ...projectQuestions,
  ...dataQuestions,
  ...basicQuestions,
  ...designQuestions,
]
