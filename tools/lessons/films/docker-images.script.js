// 교육 영상 "Docker: 이미지와 층": 말 (자막). 그림은 docker-images.js.
export default {
  id: 'docker-images',
  title: 'Docker: 이미지와 층',
  teacher: 'haneul',
  lines: [
    { id: 'same', text: '내 컴퓨터에서는 됐는데. 이 말을 없애려고, 코드와 실행 환경을 통째로 묶어요.', gap: 0.4 },
    { id: 'image', text: '그 묶음이 이미지예요. 이미지로 띄운 실행 하나하나가 컨테이너고요.', gap: 0.7 },
    {
      id: 'layer',
      text: '이미지는 층으로 쌓여요. Dockerfile 의 한 줄이, 층 하나가 돼요.',
      say: '이미지는 층으로 쌓여요. 도커파일의 한 줄이, 층 하나가 돼요.',
      gap: 0.6,
    },
    { id: 'cache', text: '다시 만들 때, 바뀌지 않은 층은 그대로 써요. 이게 캐시예요.', gap: 0.6 },
    { id: 'below', text: '그런데 한 층이 바뀌면, 그 위에 쌓인 층은 모두 다시 만들어요.', gap: 0.6 },
    { id: 'slow', text: '코드를 먼저 넣으면, 코드 한 줄만 고쳐도 패키지를 전부 다시 받아요.', gap: 0.6 },
    { id: 'order', text: '순서를 바꿔요. 잘 안 바뀌는 패키지를 먼저, 자주 바뀌는 코드는 나중에.', gap: 0.6 },
    { id: 'fast', text: '이제 코드를 고쳐도, 맨 위 한 층만 다시 만들면 돼요.', gap: 0.7 },
    { id: 'secret', text: '비밀번호는 층에 넣지 마세요. 이미지를 받은 사람은 누구나 꺼내 볼 수 있어요.', gap: 0.7 },
    { id: 'end', text: '안 바뀌는 것부터 아래에. 이것만 지켜도 빌드가 빨라져요.', gap: 1.8 },
  ],
}
