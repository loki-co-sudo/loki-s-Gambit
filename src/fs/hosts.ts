import { VirtualFileSystem } from "./vfs";
import { createPracticeServerFileSystem } from "./practiceServer";
import { createTargetServerFileSystem } from "./targetServer";

export interface HostPort {
  port: number;
  service: string;
}

export interface HostDef {
  ip: string;
  hostname: string;
  ports: HostPort[];
  sshUser: string;
  sshPassword: string;
  buildFs: () => VirtualFileSystem;
}

const HOSTS: HostDef[] = [
  {
    ip: "10.0.2.50",
    hostname: "oliver-test",
    ports: [
      { port: 22, service: "ssh" },
      { port: 80, service: "http" },
    ],
    sshUser: "user",
    sshPassword: "MindTheGap1",
    buildFs: createPracticeServerFileSystem,
  },
  {
    ip: "10.0.2.15",
    hostname: "target-server",
    ports: [
      { port: 22, service: "ssh" },
      { port: 80, service: "http" },
    ],
    sshUser: "user",
    sshPassword: "Summer2024!",
    buildFs: createTargetServerFileSystem,
  },
];

export function findHostByIp(ip: string): HostDef | undefined {
  return HOSTS.find((h) => h.ip === ip || h.hostname === ip);
}

/** パーツ選択方式のUIで対象IPの選択肢として提示する既知ホストの一覧。 */
export const KNOWN_HOST_IPS: string[] = HOSTS.map((h) => h.ip);
