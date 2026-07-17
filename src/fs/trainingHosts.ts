import type { HostDef } from "./hosts";
import { dir, VirtualFileSystem } from "./vfs";

/** 訓練用ホストはSSH接続を伴わないドリルにしか使わないため、VFSは空でよい。 */
function emptyFs(): VirtualFileSystem {
  return new VirtualFileSystem(dir("/", []));
}

/**
 * TRAININGモード専用のホスト群。ストーリー本編のホスト(hosts.ts の HOSTS)とは
 * IP帯(10.50.0.x)・パスワードとも完全に分離しており、練習で見た値がストーリーの
 * ネタバレにならないようにしている。ツールごとにNo.1(初心者)〜No.3(終盤級)の3段階分、
 * それぞれ専用のホストを用意する(同じホストを使い回すと2回目以降の出力が既知になってしまうため)。
 */
export const TRAINING_HOSTS: HostDef[] = [
  // --- nmap ---
  {
    ip: "10.50.0.11",
    hostname: "training-nmap-01",
    ports: [
      { port: 22, service: "ssh" },
      { port: 80, service: "http" },
      { port: 3306, service: "mysql" },
    ],
    sshUser: "trainee",
    sshPassword: "n/a",
    buildFs: emptyFs,
  },
  {
    ip: "10.50.0.12",
    hostname: "training-nmap-02",
    ports: [
      { port: 21, service: "ftp" },
      { port: 22, service: "ssh" },
      { port: 25, service: "smtp" },
      { port: 80, service: "http" },
      { port: 443, service: "https" },
      { port: 6379, service: "redis" },
    ],
    sshUser: "trainee",
    sshPassword: "n/a",
    buildFs: emptyFs,
  },
  {
    ip: "10.50.0.13",
    hostname: "training-nmap-03",
    ports: [
      { port: 21, service: "ftp" },
      { port: 22, service: "ssh" },
      { port: 25, service: "smtp" },
      { port: 80, service: "http" },
      { port: 110, service: "pop3" },
      { port: 443, service: "https" },
      { port: 3306, service: "mysql" },
      { port: 3389, service: "ms-wbt-server" },
      { port: 6379, service: "redis" },
      { port: 9200, service: "elasticsearch" },
    ],
    sshUser: "trainee",
    sshPassword: "n/a",
    buildFs: emptyFs,
  },

  // --- gobuster ---
  {
    ip: "10.50.0.22",
    hostname: "training-gobuster-01",
    ports: [{ port: 80, service: "http" }],
    sshUser: "trainee",
    sshPassword: "n/a",
    buildFs: emptyFs,
    webPaths: [
      { path: "/", status: 200 },
      { path: "/login", status: 200 },
      { path: "/images", status: 301 },
      { path: "/backup-2024", status: 200 },
    ],
  },
  {
    ip: "10.50.0.23",
    hostname: "training-gobuster-02",
    ports: [{ port: 80, service: "http" }],
    sshUser: "trainee",
    sshPassword: "n/a",
    buildFs: emptyFs,
    webPaths: [
      { path: "/", status: 200 },
      { path: "/admin", status: 301 },
      { path: "/api", status: 200 },
      { path: "/images", status: 301 },
      { path: "/login", status: 200 },
      { path: "/old-site", status: 200 },
      { path: "/uploads", status: 200 },
      { path: "/internal-backup-2025", status: 200 },
    ],
  },
  {
    ip: "10.50.0.24",
    hostname: "training-gobuster-03",
    ports: [{ port: 80, service: "http" }],
    sshUser: "trainee",
    sshPassword: "n/a",
    buildFs: emptyFs,
    webPaths: [
      { path: "/", status: 200 },
      { path: "/about", status: 200 },
      { path: "/admin", status: 403 },
      { path: "/api", status: 200 },
      { path: "/assets", status: 301 },
      { path: "/backup-old", status: 403 },
      { path: "/contact", status: 200 },
      { path: "/images", status: 301 },
      { path: "/login", status: 200 },
      { path: "/staging", status: 403 },
      { path: "/.git", status: 200 },
    ],
  },

  // --- hydra ---
  {
    ip: "10.50.0.33",
    hostname: "training-hydra-01",
    ports: [{ port: 22, service: "ssh" }],
    sshUser: "trainee",
    sshPassword: "qwerty123",
    buildFs: emptyFs,
  },
  {
    ip: "10.50.0.34",
    hostname: "training-hydra-02",
    ports: [{ port: 22, service: "ssh" }],
    sshUser: "trainee",
    sshPassword: "trustno1",
    buildFs: emptyFs,
  },
  {
    ip: "10.50.0.35",
    hostname: "training-hydra-03",
    ports: [{ port: 22, service: "ssh" }],
    sshUser: "trainee",
    sshPassword: "winter2025",
    buildFs: emptyFs,
  },
];
