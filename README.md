# 골프장 타석 상태 자동 변경 매크로

관리자 웹에 API/DB 접근 없이 브라우저로 접속해서, 로그인된 세션을 재사용해 타석 상태를 바꾸는 Playwright 매크로입니다.

## 동작 규칙

- 월요일~금요일: `09:00~10:00` 타석을 `청소점검`으로 변경
- 일요일 또는 `holidays.json`에 등록된 공휴일: `09:00~10:00` 타석을 `예약가능`으로 변경
- 토요일: 기본값은 건너뜀

토요일도 평일처럼 처리하려면 `config.json`에서 `"saturdayAction": "weekday"`로 바꾸면 됩니다.

## 준비

```bash
npm install
npm run install:browsers
cp .env.example .env
cp config.example.json config.json
cp holidays.example.json holidays.json
```

`.env`의 `ADMIN_URL`을 실제 관리자 웹 주소로 바꿉니다.

`holidays.json`은 운영 전에 반드시 확인해 주세요. 현재 파일은 2026년 한국 공휴일 예시이며, 임시공휴일이나 회사 운영 정책이 있으면 직접 추가/수정하면 됩니다.

## 1. 로그인 세션 저장

```bash
npm run login
```

브라우저가 열리면 직접 로그인하고 문자 인증까지 완료합니다. 관리자 화면에 들어간 뒤 터미널에서 Enter를 누르면 `.auth/storage-state.json`에 로그인 세션이 저장됩니다.

세션이 만료되면 다시 이 명령을 실행하면 됩니다.

## 2. 화면 셀렉터 설정

`config.json`의 `selectors` 값을 실제 관리자 웹 화면에 맞게 수정해야 합니다.

중요한 값은 다음입니다.

- `loginSuccess`: 로그인 성공 여부를 확인할 수 있는 텍스트나 요소
- `schedulePageUrl`: 타석/예약 관리 화면 URL
- `dateInput`: 날짜 입력 요소
- `searchButton`: 날짜 조회 버튼
- `seatRows`: 타석 행을 감싸는 반복 요소
- `seatName`: 타석 이름 요소
- `timeSlot`: 시간대 칸 요소
- `statusSelect`: 상태 선택 드롭다운
- `saveButton`: 저장 버튼
- `successToast`: 저장 완료를 확인할 수 있는 텍스트나 요소

Playwright 셀렉터 예시:

```json
{
  "saveButton": "button:has-text('저장')",
  "loginSuccess": "text=로그아웃",
  "dateInput": "input[type='date']"
}
```

특정 타석만 바꾸려면 `targetSeatNames`에 이름을 넣습니다. 빈 배열이면 화면에 잡히는 모든 타석을 대상으로 합니다.

```json
"targetSeatNames": ["1번 타석", "2번 타석"]
```

## 3. 로그인 후 바로 실행

직접 로그인하고 문자 인증까지 끝낸 뒤 이어서 매크로가 실행되게 하려면:

```bash
npm run run:after-login
```

브라우저가 열리면 로그인과 문자 인증을 완료합니다. 매크로는 `loginSuccess` 셀렉터가 보일 때까지 최대 10분 기다린 다음, 세션을 저장하고 바로 타석 상태 변경을 진행합니다.

## 이미 열어둔 Chrome 화면 inspect

이미 로그인해둔 일반 Chrome 화면을 기준으로 셀렉터를 뽑으려면, Chrome을 원격 디버깅 모드로 열어야 합니다. 일반적으로 이미 켜져 있는 Chrome에는 자동화 도구가 붙을 수 없습니다.

macOS에서 별도 프로필로 Chrome 열기:

```bash
/Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome --remote-debugging-port=9222 --user-data-dir=/tmp/homeknock-chrome-debug
```

그 Chrome에서 로그인/문자인증 후 원하는 화면까지 이동한 다음:

```bash
npm run inspect:existing
```

터미널에서 Enter를 누르면 현재 탭의 버튼/입력칸/표 후보가 `logs/existing-browser-inspect-....json`에 저장됩니다.

## 4. 시험 실행

실제 저장 없이 변경 대상을 로그로 확인합니다.

```bash
npm run dry-run
```

## 5. 실제 실행

```bash
npm run run
```

실행 결과는 `logs/`에 JSON으로 저장되고, 실패하면 `screenshots/`에 화면 캡처가 저장됩니다.

## 6. 주기 실행 예시

다른 컴퓨터에서 버튼 없이 돌릴 경우, 그 컴퓨터에 이 폴더를 옮긴 뒤 아래 순서로 세팅합니다.

1. Node.js 설치
2. 이 폴더에서 `npm install`
3. `npm run install:browsers`
4. `.env`의 `ADMIN_URL` 설정
5. `npm run login`으로 문자 인증까지 한 번 완료
6. 자동 실행 등록

세션이 유지되는 동안은 사람이 버튼을 누르지 않아도 정해진 시간에 실행됩니다. 다만 관리자 웹이 매일 문자 인증을 다시 요구하거나 세션을 짧게 끊는 구조라면, 완전 무인 자동화는 불가능하고 세션 만료 시 다시 `npm run login`을 해줘야 합니다.

### macOS 자동 실행

매일 오전 8시 30분 실행:

```bash
chmod +x scripts/install-macos-launchd.sh scripts/uninstall-macos-launchd.sh
./scripts/install-macos-launchd.sh
```

즉시 시험 실행:

```bash
launchctl start com.homenocktown.golf-seat-maintenance
```

자동 실행 제거:

```bash
./scripts/uninstall-macos-launchd.sh
```

### Windows 자동 실행

PowerShell을 관리자 권한으로 열고:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install-windows-task.ps1
```

즉시 시험 실행:

```powershell
Start-ScheduledTask -TaskName "Homenocktown Golf Seat Maintenance"
```

### cron으로 직접 등록할 경우

macOS/Linux에서 매일 오전 8시 30분에 실행하려면 `crontab -e`에 아래처럼 등록할 수도 있습니다.

```cron
30 8 * * * cd /Users/kim-yejin/Documents/홈노크타운 && /usr/local/bin/npm run run >> logs/cron.log 2>&1
```

`npm` 경로는 `which npm`으로 확인한 값으로 바꿔 주세요.

## 문제 해결

- `로그인 세션이 만료`: `npm run login`으로 다시 인증합니다.
- 아무 타석도 변경되지 않음: `seatRows`, `timeSlot`, `statusSelect` 셀렉터가 실제 화면과 맞는지 확인합니다.
- 저장은 됐는데 결과가 이상함: `npm run dry-run`으로 대상 날짜와 타석을 먼저 확인합니다.
