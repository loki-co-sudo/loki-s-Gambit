import type { HostDef } from "./hosts";
import { dir, VirtualFileSystem } from "./vfs";

/** 訓練用ホストはSSH接続を伴わないドリルにしか使わないため、VFSは空でよい。 */
function emptyFs(): VirtualFileSystem {
  return new VirtualFileSystem(dir("/", []));
}

/**
 * TRAININGモード専用のホスト群。ストーリー本編のホスト(hosts.ts の HOSTS)とは
 * IP帯(10.50.0.x)・パスワードとも完全に分離しており、練習で見た値がストーリーの
 * ネタバレにならないようにしている。
 */
export const TRAINING_HOSTS: HostDef[] = [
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
    ip: "10.50.0.33",
    hostname: "training-hydra-01",
    ports: [{ port: 22, service: "ssh" }],
    sshUser: "trainee",
    sshPassword: "qwerty123",
    buildFs: emptyFs,
  },
];
