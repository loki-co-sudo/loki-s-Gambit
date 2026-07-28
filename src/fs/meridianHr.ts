import { dir, file, VirtualFileSystem } from "./vfs";

const WELCOME_TEXT = `Thornbury Defence Systems — 人事アーカイブ機(移行用・旧システム)
このマシンは退役予定だが、まだ台帳データが残っている。
`;

// バイト連鎖ミッション段階3「従業員ディレクトリ/認証情報の取得」用の標的(design memo
// 「バイト連鎖ミッションの段階設計」参照)。「移行作業で古い台帳が要る」という建前で、
// hydraで割り出したパスワードは outpost-relay(段階2の標的)と使い回されている
// (組織のパスワード使い回しという、現実によくある脆弱性そのものを表現)。
const STAFF_DIRECTORY = `id,name,dept,note
1042,R.Calder,Executive,(Calder & Voss Logistics — 別件、archived)
2210,M.Okoye,IT Support,helpdesk rotation
2214,T.Abara,IT Ops,admin access - outpost-relay VPN gateway
2231,L.Whitfield,Finance,payroll
2239,S.Ng,IT Ops,junior、admin権限なし
`;

export function createMeridianHrFileSystem(): VirtualFileSystem {
  const root = dir("/", [
    dir("home", [
      dir("archive", [
        file("welcome.txt", WELCOME_TEXT),
        dir("export", [file("staff_directory.csv", STAFF_DIRECTORY)]),
      ]),
    ]),
    dir("etc", [file("passwd", "root:x:0:0:root:/root:/bin/bash\narchive:x:1001:1001:archive:/home/archive:/bin/bash\n")]),
    dir("root", []),
  ]);

  return new VirtualFileSystem(root);
}
