# Loki's Gambit

ハッキング（攻撃）・ディフェンス（防衛）・ログ解析（調査）をテーマにした、スマートフォン対応のCUI（ターミナル風）シミュレーションゲーム。

メイン画面は「メールボックス」。届いたメールを開いてミッションを受諾すると、その依頼内容がターミナルに流れ込んできて、そこからプレイヤーの操作(仮想ファイルシステム上のログ調査、Kali Linuxのペネトレーションテストツールを模したコマンドでの侵入・特権昇格など)が始まる。

## 技術スタック

- TypeScript (Vite, ビルドツールとして採用)
- ターミナルUIは自作（`xterm.js` は不使用）。仮想ファイルシステム・パスワード入力・ソフトキーボード対応など、ゲーム固有の挙動を細かく制御するため
- PWA (Web App Manifest + Service Worker) 対応。ホーム画面への追加・オフライン起動が可能
- テスト: Vitest

## セットアップ

```bash
npm install
npm run dev      # 開発サーバー (http://localhost:5173)
npm test         # テスト実行
npm run build    # 本番ビルド (dist/ に出力)
npm run preview  # ビルド結果をローカルで確認
```

## ディレクトリ構成

```
src/
  fs/         仮想ファイルシステム(VFS)と初期データ(ログ・ヒント・ホスト定義)
  shell/      トークナイザ・コマンドインタプリタ・セッション状態
  commands/   各コマンドの実装 (ls, cat, nmap, ssh, sudo, hydra, ...)
  missions/   ミッション管理(進捗・フラグ判定・メール本文)
  ui/         メール画面(MailView)・ターミナルUI・マトリックス背景・ショートカットバー
public/       manifest.json, service-worker.js, アイコン
```

## ゲームシステム(メール → ターミナル)

- 起動直後の画面は **MAIL**(受信トレイ)。各ミッションは1通のメールとして届く(未読/対応中/完了のステータス表示付き)。
- メールを開くと本文(依頼内容のストーリー)が表示され、「ミッションを開始する」ボタンでミッションを受諾できる。
- 受諾すると自動的に **TERMINAL** 画面に切り替わり、そのミッションのブリーフィングが1行ずつ端末に流れ込んでくる(`Terminal.deliverMissionBriefing`)。そこからプレイヤーはコマンドを打って調査・攻略を進める。
- 画面上部の `MAIL` / `TERMINAL` タブでいつでも両画面を行き来できる。一度受諾したミッションのメールを開き直した場合は、ブリーフィングの再送信はせずそのまま端末に切り替わる。
- ターミナルのセッション(仮想ファイルシステム・SSH接続状態など)は画面切り替えの間も保持され続ける、単一の継続したセッション。

## 実装済みコマンド

- 基本操作: `ls`, `cd`, `pwd`, `cat`, `clear`, `echo`, `grep`, `help`, `whoami`, `id`, `hostname`
- 偵察: `nmap`, `ping`, `ifconfig`, `ip`, `dig`, `whois`, `curl`, `wget`
- 侵入・攻撃: `ssh`, `exit`, `sudo`, `su`, `hydra`
- Kaliツール(簡易シミュレーション): `ps`, `netstat`, `searchsploit`, `john`, `hashcat`, `sqlmap`, `aircrack-ng`, `tcpdump`, `msfconsole`, `nikto`, `gobuster`
- ミッション: `submit <answer>`, `missions`

`john` / `hashcat` / `sqlmap` / `aircrack-ng` / `tcpdump` / `msfconsole` はKali Linuxの雰囲気を再現するための簡易フレーバー実装で、詳細な判定ロジックは今後のアップデートで拡張予定。コマンドは `src/commands/` に `Command` オブジェクトを追加し `src/commands/index.ts` の `ALL_COMMANDS` に登録するだけで追加できる。

## 実装済みミッション

1. **不正アクセスの調査**: `/var/log/auth.log` を `grep` などで解析し、不正アクセス元IP（`192.168.1.100`）を `submit` で報告する。
2. **特権昇格**: `nmap`/`hydra`/`ssh` で `target-server (10.0.2.15)` に侵入し、`sudo -l` で `NOPASSWD: /usr/bin/find` を発見、`sudo find . -exec /bin/sh ;` (または `sudo su`) を実行してroot権限を奪取する（プロンプトが `$` から `#` に変化する）。

`target-server` へのSSHパスワードは `hydra -l user -P /usr/share/wordlists/rockyou-mini.txt ssh://10.0.2.15` で発見できる（ローカルの `/usr/share/wordlists/rockyou-mini.txt` に含まれる）。

## ビジュアルデザイン

映画「マトリックス」を意識したサイバーパンク風の見た目。

- `src/ui/matrixRain.ts`: Canvas上にカタカナ・英数字が流れ落ちる「デジタルレイン」をアプリ全体の背景に常時描画(`prefers-reduced-motion` 設定時は無効化、タブが非表示の間は自動停止)
- **ターミナル画面はあえて完全に不透明**にし、背景のレインが文字に被らないクラシックな端末の見た目を維持。マトリックスの雰囲気は主にMAIL画面の半透明パネルの背後や、画面の余白部分で楽しめる
- ターミナル文字にグリーングロー(`text-shadow`)を付与
- CRT風のスキャンライン・画面端のビネット・微弱なフリッカーを `.crt-overlay` でオーバーレイ表示

## モバイル対応

- 画面下部に入力欄とショートカットボタン（Tab補完 / Ctrl+C / ls / cd / cat / grep / nmap / ssh / sudo -l / submit / clear）を固定配置
- 画面のどこをタップしても入力欄にフォーカスが移動
- `window.visualViewport` を利用し、ソフトウェアキーボード表示時にレイアウトが崩れないよう高さを動的調整
- PWAとして `manifest.json` の `standalone` / `portrait` 設定でホーム画面から全画面起動可能

## 開発ルール

`CLAUDE.md` を参照。機能・挙動の変更時はこのREADMEも同じコミットで更新すること。
