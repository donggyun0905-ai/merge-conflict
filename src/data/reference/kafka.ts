import type { RefEntry } from './types'

/**
 * Kafka: the command-line tools that ship with Kafka (bin/kafka-*.sh), run in the terminal against
 * the practice cluster (three brokers, the company's orders · clicks topics). Examples that read
 * offsets use a new topic of their own, so the company's producers do not change the numbers.
 */
const B = '--bootstrap-server localhost:9092'
const topics = (args: string) => `kafka-topics.sh ${B} ${args}`
const groups = (args: string) => `kafka-consumer-groups.sh ${B} ${args}`
const configs = (args: string) => `kafka-configs.sh ${B} --entity-type topics ${args}`
const PAYMENTS = topics('--create --topic payments --partitions 3 --replication-factor 3')
/** Messages to send: written to a file first (shown above the example), then piped to the producer. */
const lines = (...l: string[]) => ({ 'payments.txt': l.join('\n') + '\n' })
const PRODUCE = `cat payments.txt | kafka-console-producer.sh ${B} --topic payments --property parse.key=true --property key.separator=:`
const tool = (name: string, flags: string) => new RegExp(`${name}(\\.sh)?\\b.*--(${flags})\\b`)

export const kafkaEntries: RefEntry[] = [
  {
    id: 'kafka-topics-list',
    name: 'kafka-topics --list',
    summary: '토픽 목록',
    syntax: ['kafka-topics.sh --bootstrap-server 호스트:포트 --list'],
    body: '클러스터에 있는 토픽 이름을 보여 줘요. 모든 kafka-*.sh 도구는 어느 클러스터에 붙을지 `--bootstrap-server` 로 알려 줘야 해요. 브로커 하나만 적어도 클러스터 전체를 알아내요.',
    options: [
      ['--bootstrap-server', '붙을 브로커 (localhost:9092)'],
      ['--exclude-internal', '__consumer_offsets 같은 내부 토픽 빼기'],
    ],
    examples: [
      {
        title: '회사 클러스터의 토픽',
        steps: [{ cmd: topics('--list --exclude-internal'), out: 'clicks\norders\norders.dlq' }],
      },
    ],
    cautions: ['토픽 이름에 `.` 과 `_` 를 섞어 쓰지 마세요. 지표 이름에서 둘이 같아져 헷갈려요.'],
    chapters: ['event-outbox'],
    seeAlso: ['kafka-topics-describe', 'kafka-topics-create'],
    pattern: tool('kafka-topics', 'list'),
  },
  {
    id: 'kafka-topics-describe',
    name: 'kafka-topics --describe',
    summary: '파티션 · 리더 · 복제본 보기',
    syntax: ['kafka-topics.sh --bootstrap-server … --describe --topic 토픽'],
    body: '토픽의 파티션마다 **리더**(읽고 쓰기를 받는 브로커), **Replicas**(복사본을 가진 브로커), **Isr**(따라잡은 복사본)를 보여 줘요. Isr 이 Replicas 보다 적으면 어떤 브로커가 뒤처진 거예요.',
    options: [
      ['--topic', '토픽 하나 (빼면 전부)'],
      ['PartitionCount · ReplicationFactor', '파티션 수 · 복사본 수'],
      ['Configs', '기본값과 다른 토픽 설정'],
    ],
    examples: [
      {
        title: '주문 토픽',
        steps: [
          {
            cmd: topics('--describe --topic orders'),
            out: 'Topic: orders\tTopicId: MwOT9cUS2djRHNZzqr-xyN\tPartitionCount: 3\tReplicationFactor: 3\tConfigs: \n\tTopic: orders\tPartition: 0\tLeader: 2\tReplicas: 2,3,1\tIsr: 2,3,1\tElr: \tLastKnownElr: \n\tTopic: orders\tPartition: 1\tLeader: 3\tReplicas: 3,1,2\tIsr: 3,1,2\tElr: \tLastKnownElr: \n\tTopic: orders\tPartition: 2\tLeader: 1\tReplicas: 1,2,3\tIsr: 1,2,3\tElr: \tLastKnownElr:',
          },
        ],
      },
    ],
    cautions: ['복사본이 3이어도 브로커 하나가 죽으면 Isr 이 둘로 줄어요. 둘 다 죽기 전에 복구해요.'],
    chapters: ['event-consumer-lag'],
    seeAlso: ['kafka-topics-create', 'kafka-configs'],
    pattern: tool('kafka-topics', 'describe'),
  },
  {
    id: 'kafka-topics-create',
    name: 'kafka-topics --create',
    summary: '토픽 만들기 (파티션 수 · 복사본 · 설정)',
    syntax: ['kafka-topics.sh … --create --topic 토픽 --partitions n --replication-factor n [--config 키=값]'],
    body: '파티션 수는 **동시에 읽을 수 있는 컨슈머 수의 상한**이에요. 최대 처리량 ÷ 컨슈머 하나의 처리량 이상으로 정해요. 복사본은 보통 3. 보존 기간 같은 설정은 `--config` 로 같이 줘요.',
    options: [
      ['--partitions', '파티션 수 (나중에 늘릴 수는 있지만 줄일 수는 없음)'],
      ['--replication-factor', '복사본 수 (브로커 수 이하)'],
      ['--config retention.ms=…', '토픽 설정'],
      ['--if-not-exists', '이미 있으면 조용히 넘어가기'],
    ],
    examples: [
      {
        title: '지연 알림 토픽',
        steps: [
          {
            cmd: topics(
              '--create --topic bus.delay --partitions 6 --replication-factor 3 --config retention.ms=86400000',
            ),
            out: "WARNING: Due to limitations in metric names, topics with a period ('.') or underscore ('_') could collide. To avoid issues it is best to use either, but not both.\nCreated topic bus.delay.",
          },
          {
            cmd: topics('--create --topic bus.delay --partitions 6 --replication-factor 3'),
            out: "WARNING: Due to limitations in metric names, topics with a period ('.') or underscore ('_') could collide. To avoid issues it is best to use either, but not both.\nError while executing topic command : Topic 'bus.delay' already exists.",
          },
          {
            cmd: topics('--create --topic huge --partitions 3 --replication-factor 5'),
            out: 'Error while executing topic command : Unable to replicate the partition 5 time(s): The target replication factor of 5 cannot be reached because only 3 broker(s) are registered.',
          },
        ],
      },
    ],
    cautions: ['키가 있는 메시지는 키의 해시로 파티션이 정해져요. 파티션 수를 바꾸면 같은 키가 다른 파티션으로 가요.'],
    chapters: ['streaming-design'],
    seeAlso: ['kafka-topics-alter', 'kafka-configs'],
    pattern: tool('kafka-topics', 'create'),
  },
  {
    id: 'kafka-topics-alter',
    name: 'kafka-topics --alter',
    summary: '파티션 늘리기',
    syntax: ['kafka-topics.sh … --alter --topic 토픽 --partitions n'],
    body: '파티션은 늘리기만 할 수 있어요. 컨슈머를 더 붙이고 싶은데 파티션이 모자랄 때 써요. 토픽 설정(보존 기간 등)은 `--alter` 가 아니라 kafka-configs 로 바꿔요.',
    options: [['--partitions', '새 파티션 수 (지금보다 커야 함)']],
    examples: [
      {
        title: '3개에서 6개로',
        setup: [PAYMENTS],
        steps: [
          {
            cmd: topics('--alter --topic payments --partitions 6'),
            out: 'WARNING: If partitions are increased for a topic that has a key, the partition logic or ordering of the messages will be affected\nAdding partitions succeeded!',
          },
          {
            cmd: topics('--alter --topic payments --partitions 2'),
            out: 'Error while executing topic command : Topic currently has 6 partitions, which is higher than the requested 2.',
          },
        ],
      },
    ],
    cautions: [
      '같은 키의 순서가 중요한 토픽은 늘리기 전에 생각해요. 늘린 뒤 들어오는 메시지는 다른 파티션으로 갈 수 있어요.',
    ],
    chapters: ['streaming-design'],
    seeAlso: ['kafka-topics-create', 'kafka-groups-describe'],
    pattern: tool('kafka-topics', 'alter'),
  },
  {
    id: 'kafka-topics-delete',
    name: 'kafka-topics --delete',
    summary: '토픽 지우기',
    syntax: ['kafka-topics.sh … --delete --topic 토픽'],
    body: '토픽과 그 안의 메시지를 모두 지워요. 되돌릴 수 없어요. 지우기 전에 그 토픽을 읽는 컨슈머 그룹이 없는지 먼저 봐요.',
    options: [['--if-exists', '없어도 오류 없이']],
    examples: [
      {
        title: '디버깅용 복사 토픽 정리',
        setup: [topics('--create --topic clicks.debug --partitions 1 --replication-factor 1')],
        steps: [
          { cmd: groups('--describe --all-groups | grep clicks.debug'), out: '' },
          { cmd: topics('--delete --topic clicks.debug'), out: '' },
          { cmd: topics('--list --exclude-internal'), out: 'clicks\norders\norders.dlq' },
        ],
      },
    ],
    cautions: ['이름을 두 번 확인해요. `clicks` 와 `clicks.debug` 는 한 글자 차이예요.'],
    danger: '서비스가 쓰는 토픽을 지우면 그 안의 메시지는 돌아오지 않아요.',
    chapters: ['kafka-retention'],
    seeAlso: ['kafka-groups-describe', 'kafka-configs'],
    pattern: tool('kafka-topics', 'delete'),
  },
  {
    id: 'kafka-configs',
    name: 'kafka-configs',
    summary: '토픽 설정 보기 · 바꾸기 (보존 기간)',
    syntax: [
      'kafka-configs.sh … --entity-type topics --entity-name 토픽 --describe',
      'kafka-configs.sh … --entity-type topics --entity-name 토픽 --alter --add-config 키=값',
    ],
    body: '토픽마다 기본값과 다른 설정을 보고 바꿔요. 디스크 장애에서 가장 먼저 보는 건 **retention.ms**(보존 기간): -1 이면 영원히 쌓아요.',
    options: [
      ['retention.ms', '보존 기간 (밀리초, -1 은 무한)'],
      ['retention.bytes', '파티션당 보존 크기'],
      ['cleanup.policy', 'delete (오래된 것 지움) · compact (키마다 마지막 값만)'],
      ['--delete-config 키', '설정을 지워 기본값으로'],
    ],
    examples: [
      {
        title: '영원히 쌓던 토픽 되돌리기',
        setup: [configs('--entity-name clicks --alter --add-config retention.ms=-1')],
        steps: [
          {
            cmd: configs('--entity-name clicks --describe'),
            out: 'Dynamic configs for topic clicks are:\n  retention.ms=-1 sensitive=false synonyms={DYNAMIC_TOPIC_CONFIG:retention.ms=-1, DEFAULT_CONFIG:log.retention.hours=168}',
          },
          {
            cmd: configs('--entity-name clicks --alter --add-config retention.ms=86400000'),
            out: 'Completed updating config for topic clicks.',
          },
          {
            cmd: configs('--entity-name clicks --describe'),
            out: 'Dynamic configs for topic clicks are:\n  retention.ms=86400000 sensitive=false synonyms={DYNAMIC_TOPIC_CONFIG:retention.ms=86400000, DEFAULT_CONFIG:log.retention.hours=168}',
          },
        ],
      },
    ],
    cautions: ['보존 기간을 너무 짧게 하면 늦게 읽는 그룹(밤 배치)이 읽기 전에 지워져요.'],
    chapters: ['kafka-retention'],
    seeAlso: ['kafka-topics-describe', 'kafka-topics-delete'],
    pattern: /kafka-configs/,
  },
  {
    id: 'kafka-producer',
    name: 'kafka-console-producer',
    summary: '메시지 보내기 (키:값)',
    syntax: ['kafka-console-producer.sh … --topic 토픽 [--property parse.key=true --property key.separator=:]'],
    body: '한 줄이 메시지 하나예요. `parse.key=true` 면 `키:값` 으로 나눠 보내요. 같은 키는 늘 같은 파티션으로 가서 순서가 지켜져요. 터미널에선 파이프로 줄을 넘겨요.',
    options: [
      ['parse.key=true · key.separator=:', '키와 값 나누기'],
      ['키 없이', '파티션에 고르게 (순서는 파티션 안에서만)'],
    ],
    examples: [
      {
        title: '회원별로 보내고 어디로 갔는지 보기',
        setup: [PAYMENTS],
        files: lines('u1:결제 승인', 'u2:결제 승인', 'u1:결제 취소'),
        steps: [
          { cmd: PRODUCE, out: '' },
          {
            cmd: `kafka-console-consumer.sh ${B} --topic payments --from-beginning --max-messages 3 --property print.key=true --property print.partition=true`,
            out: 'Partition:0\tu2\t결제 승인\nPartition:1\tu1\t결제 승인\nPartition:1\tu1\t결제 취소\nProcessed a total of 3 messages',
          },
        ],
      },
    ],
    cautions: ['키가 한쪽에 몰리면(인기 회원 하나) 그 파티션만 밀려요.'],
    chapters: ['event-outbox'],
    seeAlso: ['kafka-consumer', 'kafka-topics-create'],
    pattern: /kafka-console-producer/,
  },
  {
    id: 'kafka-consumer',
    name: 'kafka-console-consumer',
    summary: '메시지 읽기',
    syntax: ['kafka-console-consumer.sh … --topic 토픽 [--from-beginning] [--group 그룹] [--max-messages n]'],
    body: '토픽의 메시지를 읽어 보여 줘요. 그룹 없이 읽으면 아무 기록도 남지 않아요. `--group` 을 주면 그 그룹의 오프셋을 커밋해서, 다음에 이어서 읽어요.',
    options: [
      ['--from-beginning', '처음부터 (그룹에 커밋된 오프셋이 없을 때만)'],
      ['--max-messages n', 'n 개 읽고 끝내기'],
      ['--group', '컨슈머 그룹으로 읽고 커밋'],
      ['--property print.key=true · print.partition=true · print.offset=true', '키 · 파티션 · 오프셋도 보이기'],
    ],
    examples: [
      {
        title: '그룹으로 읽으면 이어서 읽는다',
        files: lines('u1:a', 'u1:b', 'u1:c'),
        setup: [PAYMENTS, PRODUCE],
        steps: [
          {
            cmd: `kafka-console-consumer.sh ${B} --topic payments --group audit --from-beginning --max-messages 2`,
            out: 'a\nb\nProcessed a total of 2 messages',
          },
          {
            cmd: `kafka-console-consumer.sh ${B} --topic payments --group audit --from-beginning --max-messages 1`,
            out: 'c\nProcessed a total of 1 messages',
          },
        ],
      },
    ],
    cautions: [
      '운영 그룹 이름으로 콘솔 컨슈머를 붙이면 그 그룹이 리밸런스되고 메시지를 나눠 가져가요. 확인용은 새 그룹 이름으로.',
    ],
    chapters: ['event-consumer-lag', 'exactly-once'],
    seeAlso: ['kafka-producer', 'kafka-groups-describe'],
    pattern: /kafka-console-consumer/,
  },
  {
    id: 'kafka-groups-describe',
    name: 'kafka-consumer-groups --describe',
    summary: '그룹의 오프셋 · 밀린 양(LAG) · 누가 읽는지',
    syntax: [
      'kafka-consumer-groups.sh … --list',
      'kafka-consumer-groups.sh … --describe --group 그룹 [--members] [--state]',
    ],
    body: '파티션마다 **CURRENT-OFFSET**(그룹이 커밋한 위치), **LOG-END-OFFSET**(마지막 메시지 다음), **LAG**(아직 못 읽은 수)를 보여 줘요. LAG 이 한 파티션만 크면 키 쏠림, 다 같이 크면 컨슈머가 모자란 거예요.',
    options: [
      ['--list', '그룹 목록'],
      ['--all-groups', '모든 그룹'],
      ['--members', '멤버마다 몇 개 파티션을 맡았는지'],
      ['--state', 'Stable (돌고 있음) · Empty (아무도 없음)'],
    ],
    examples: [
      {
        title: '읽고 난 뒤 밀린 양',
        files: lines('u1:a', 'u2:b', 'u3:c', 'u4:d'),
        setup: [
          PAYMENTS,
          PRODUCE,
          `kafka-console-consumer.sh ${B} --topic payments --group audit --from-beginning --max-messages 2`,
        ],
        steps: [
          {
            cmd: groups('--describe --group audit'),
            out: "\nConsumer group 'audit' has no active members.\n\nGROUP TOPIC    PARTITION CURRENT-OFFSET LOG-END-OFFSET LAG CONSUMER-ID HOST CLIENT-ID\naudit payments 0         2              2              0   -           -    -\naudit payments 1         0              2              2   -           -    -\naudit payments 2         0              0              0   -           -    -",
          },
          {
            cmd: groups('--describe --group audit --state'),
            out: '\nGROUP COORDINATOR (ID) ASSIGNMENT-STRATEGY STATE #MEMBERS\naudit kafka-3:9092 (3)                     Empty 0',
          },
        ],
      },
    ],
    cautions: ['콘솔 컨슈머가 끝나면 그룹은 Empty 가 돼요. 오프셋은 남아 있어요.'],
    chapters: ['event-consumer-lag'],
    seeAlso: ['kafka-groups-reset', 'kafka-consumer'],
    pattern: tool('kafka-consumer-groups', 'describe|list'),
  },
  {
    id: 'kafka-groups-reset',
    name: 'kafka-consumer-groups --reset-offsets',
    summary: '그룹이 읽을 위치 옮기기 (다시 읽기 · 건너뛰기)',
    syntax: [
      'kafka-consumer-groups.sh … --group 그룹 --topic 토픽 --reset-offsets --to-earliest | --to-latest | --to-offset n | --shift-by n [--dry-run | --execute]',
    ],
    body: '그룹의 커밋 위치를 옮겨요. 기본은 **--dry-run**(계획만 보여 줌)이고, `--execute` 를 붙여야 바뀌어요. 그룹이 돌고 있으면(Stable) 거절돼요. 앱을 멈춘 뒤에 해요.',
    options: [
      ['--to-earliest · --to-latest', '처음 · 끝으로'],
      ['--to-offset n · --shift-by n', '정한 위치 · 앞뒤로 n'],
      ['--to-datetime 2026-03-06T00:00:00.000', '그 시각의 위치로'],
      ['--dry-run · --execute', '계획만 · 실제로'],
    ],
    examples: [
      {
        title: '처음부터 다시 읽게',
        files: lines('u1:a', 'u2:b', 'u3:c'),
        setup: [
          PAYMENTS,
          PRODUCE,
          `kafka-console-consumer.sh ${B} --topic payments --group audit --from-beginning --max-messages 3`,
        ],
        steps: [
          {
            cmd: groups('--group audit --topic payments --reset-offsets --to-earliest'),
            out: 'WARN: No action will be performed as the --execute option is missing. In a future major release, the default behavior of this command will be to prompt the user before executing the reset rather than doing a dry run. You should add the --dry-run option explicitly if you are scripting this command and want to keep the current default behavior without prompting.\n\nGROUP TOPIC    PARTITION NEW-OFFSET\naudit payments 0         0\naudit payments 1         0\naudit payments 2         0',
          },
          {
            cmd: groups('--group audit --topic payments --reset-offsets --to-earliest --execute'),
            out: '\nGROUP TOPIC    PARTITION NEW-OFFSET\naudit payments 0         0\naudit payments 1         0\naudit payments 2         0',
          },
        ],
      },
    ],
    cautions: ['처음부터 다시 읽게 하면 이미 처리한 메시지가 또 와요. 컨슈머가 멱등해야 안전해요.'],
    danger: '운영 그룹을 `--to-latest` 로 옮기면 그 사이 메시지는 영영 처리되지 않아요.',
    chapters: ['exactly-once', 'event-consumer-lag'],
    seeAlso: ['kafka-groups-describe', 'kafka-consumer'],
    pattern: /--reset-offsets/,
  },
]
