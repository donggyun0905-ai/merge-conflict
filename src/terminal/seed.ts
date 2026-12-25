import git from 'isomorphic-git'
import { HOME, REPO_DIR, exists, mainDisk, mkdirp, readText, wipeDiskNow, writeText } from './fs'
import type { Disk } from './fs'

const HANGYEOL = { name: '한결', email: 'hangyeol@dativus.example' }
const PREDECESSOR = { name: '전임자', email: 'former@dativus.example' }

const WELCOME_NOTE = `(주)다티부스 사내 PC에 오신 것을 환영합니다.

- 명령어 목록: help
- 오늘의 업무는 왼쪽 메신저를 확인하세요.
- 공부가 필요하면 상단의 [사내 위키] 탭을 열어보세요.
`

const README = `# 맑은 출근길 (commute-app)

출근길 날씨 · 미세먼지 · 버스 도착 정보를 한 화면에 보여주는 사내 데스크톱 앱.

## 구조
- src/WeatherService.java : 기상청 단기예보 API 수집
- src/DustService.java    : 에어코리아 미세먼지 API 수집
- src/DustGrade.java      : 미세먼지 등급 계산
- src/BusService.java     : 버스 도착 정보 API 수집

## 브랜치 규칙
- main 브랜치에 직접 push 금지
- 버그 수정: fix/<내용>, 기능 추가: feat/<내용>
`

const WEATHER = `package commute;

public class WeatherService {

    private static final String ENDPOINT =
        "https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getUltraSrtNcst";

    public Weather fetch(int nx, int ny) {
        String xml = HttpClient.get(ENDPOINT, nx, ny);
        return WeatherParser.parse(xml);
    }
}
`

const BUS = `package commute;

public class BusService {

    private final Cache<String, BusArrival> cache = new Cache<>(30); // seconds

    public BusArrival arrival(String stationId) {
        return cache.getOrLoad(stationId, () -> BusApi.fetch(stationId));
    }
}
`

const DUST_SERVICE = `package commute;

public class DustService {

    public int pm10(String station) {
        String xml = HttpClient.get(AirKoreaApi.URL, station);
        return AirKoreaParser.pm10(xml);
    }
}
`

export const DUST_GRADE_PATH = 'src/DustGrade.java'

const DUST_GRADE_BUGGY = `package commute;

/**
 * 미세먼지(PM10) 농도로 등급을 계산한다.
 * 환경부 기준 (단위: ㎍/㎥)
 *   좋음 0~30 / 보통 31~80 / 나쁨 81~150 / 매우 나쁨 151 이상
 */
public class DustGrade {

    public static String of(int pm10) {
        if (pm10 <= 80) return "좋음";
        if (pm10 <= 80) return "보통";
        if (pm10 <= 150) return "나쁨";
        return "매우 나쁨";
    }
}
`

async function commitFiles(
  disk: Disk,
  files: Record<string, string>,
  message: string,
  author: { name: string; email: string },
  isoDate: string,
) {
  const { fs } = disk
  for (const [path, text] of Object.entries(files)) {
    const full = `${REPO_DIR}/${path}`
    await disk.mkdirp(full.slice(0, full.lastIndexOf('/')))
    await disk.writeText(full, text)
    await git.add({ fs, dir: REPO_DIR, filepath: path })
  }
  await git.commit({
    fs,
    dir: REPO_DIR,
    message,
    author: { ...author, timestamp: Math.floor(Date.parse(isoDate) / 1000), timezoneOffset: -540 },
  })
}

/** Create the legacy "맑은 출근길" repo (with its dust grade bug) on a disk. */
export async function seedCommuteApp(disk: Disk) {
  await disk.mkdirp(REPO_DIR)
  await git.init({ fs: disk.fs, dir: REPO_DIR, defaultBranch: 'main' })
  await commitFiles(
    disk,
    { 'README.md': README, 'src/WeatherService.java': WEATHER, 'src/BusService.java': BUS },
    'feat: 출근길 앱 초기 구조',
    HANGYEOL,
    '2025-04-02T10:00:00+09:00',
  )
  await commitFiles(
    disk,
    { 'src/DustService.java': DUST_SERVICE },
    'feat: 에어코리아 미세먼지 수집 추가',
    HANGYEOL,
    '2025-05-10T15:30:00+09:00',
  )
  await commitFiles(
    disk,
    { [DUST_GRADE_PATH]: DUST_GRADE_BUGGY },
    'feat: 미세먼지 등급 표시',
    PREDECESSOR,
    '2025-06-20T18:55:00+09:00',
  )
}

// Written last, so its presence means the disk was fully set up.
// Its content ties a save game to this exact disk.
const DISK_ID_FILE = '/etc/dativus/disk-id'

/** Set up the work PC's disk on first run; returns the id that ties a save to it. */
export async function prepareMainDisk(): Promise<{ diskId: string; fresh: boolean }> {
  await mkdirp('/tmp')
  if (await exists(DISK_ID_FILE)) {
    return { diskId: (await readText(DISK_ID_FILE)).trim(), fresh: false }
  }
  if (await exists('/home')) wipeDiskNow() // a previous setup was interrupted

  await mkdirp(HOME)
  await writeText(`${HOME}/welcome.txt`, WELCOME_NOTE)
  await seedCommuteApp(mainDisk)

  const diskId = crypto.randomUUID()
  await mkdirp('/etc/dativus')
  await writeText(DISK_ID_FILE, diskId)
  return { diskId, fresh: true }
}

export const COWORKER = { name: '박지훈 대리', email: 'jihoon@dativus.example' }
export const DEVIL = { name: '마도진', email: 'madojin@dativus.example' }
export { HANGYEOL }

/** Replace (or add, or with null remove) one file in a tree, returning the new tree's oid. */
async function putInTree(
  disk: Disk,
  treeOid: string | null,
  parts: string[],
  blobOid: string | null,
  dir = REPO_DIR,
): Promise<string> {
  const { fs } = disk
  const entries = treeOid ? (await git.readTree({ fs, dir, oid: treeOid })).tree : []
  const [name, ...rest] = parts
  const existing = entries.find((e) => e.path === name)
  const others = entries.filter((e) => e.path !== name)
  if (!rest.length) {
    if (blobOid) others.push({ mode: '100644', path: name!, oid: blobOid, type: 'blob' })
  } else {
    const sub = await putInTree(disk, existing?.type === 'tree' ? existing.oid : null, rest, blobOid, dir)
    others.push({ mode: '040000', path: name!, oid: sub, type: 'tree' })
  }
  return git.writeTree({ fs, dir, tree: others })
}

/**
 * Add a commit to a branch straight in the repository, without touching the working folder
 * or the index — so a coworker's work can appear while the player has their own changes open.
 * Creates the branch from `from` if needed. Returns the new commit's oid.
 * `dir` is another repository (default: commute-app); `merge` adds a second parent, as a
 * coworker's pull request merged into the branch.
 */
export async function commitToBranch(
  disk: Disk,
  opts: {
    branch: string
    from?: string
    files: Record<string, string | null>
    message: string
    author: { name: string; email: string }
    isoDate: string
    dir?: string
    merge?: string
  },
): Promise<string> {
  const { fs } = disk
  const dir = opts.dir ?? REPO_DIR
  const branches = await git.listBranches({ fs, dir })
  const parent = branches.includes(opts.branch)
    ? await git.resolveRef({ fs, dir, ref: opts.branch })
    : await git.resolveRef({ fs, dir, ref: opts.from ?? 'main' })
  let tree = (await git.readCommit({ fs, dir, oid: parent })).commit.tree
  for (const [path, text] of Object.entries(opts.files)) {
    const blob = text === null ? null : await git.writeBlob({ fs, dir, blob: new TextEncoder().encode(text) })
    tree = await putInTree(disk, tree, path.split('/'), blob, dir)
  }
  const when = { timestamp: Math.floor(Date.parse(opts.isoDate) / 1000), timezoneOffset: -540 }
  const oid = await git.writeCommit({
    fs,
    dir,
    commit: {
      message: opts.message + '\n',
      tree,
      parent: opts.merge ? [parent, opts.merge] : [parent],
      author: { ...opts.author, ...when },
      committer: { ...opts.author, ...when },
    },
  })
  await git.writeRef({ fs, dir, ref: `refs/heads/${opts.branch}`, value: oid, force: true })
  return oid
}

export async function branchExists(disk: Disk, name: string): Promise<boolean> {
  return (await git.listBranches({ fs: disk.fs, dir: REPO_DIR })).includes(name)
}
