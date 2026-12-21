import ws from "k6/ws";
import { check } from "k6";

export const options = {
  vus: 50,
  duration: "20s",
};

export default function () {
  const url = __ENV.WS_URL || "ws://localhost:4000/ws?matchId=demo&since=0";
  const res = ws.connect(url, {}, function (socket) {
    socket.on("message", (data) => {
      const msg = JSON.parse(data);
      check(msg, {
        "valid frame": (m) => Boolean(m.type),
      });
    });
    socket.setTimeout(() => {
      socket.close();
    }, 15000);
  });
  check(res, { "status is 101": (r) => r && r.status === 101 });
}
