"""Start the four actual API processes, check HTTP routing, then stop just one of them."""

from contextlib import ExitStack
import os, sys, tempfile, subprocess, time, socket
import httpx


def port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def stop(p):
    if p.poll() is None:
        p.terminate()
        try:
            p.wait(8)
        except subprocess.TimeoutExpired:
            p.kill()
            p.wait()


def main():
    with ExitStack() as stack:
        os.environ["DATA_DIR"] = stack.enter_context(tempfile.TemporaryDirectory())
        children = []
        for i in range(1, 5):
            name = f"da{i}"
            number = port()
            url = f"http://127.0.0.1:{number}"
            p = subprocess.Popen(
                [
                    sys.executable,
                    "-m",
                    "uvicorn",
                    "service:create_app",
                    "--factory",
                    "--host",
                    "127.0.0.1",
                    "--port",
                    str(number),
                    "--log-level",
                    "warning",
                ],
                env={
                    **os.environ,
                    "MODULE": name,
                    "OMP_NUM_THREADS": "1",
                    "OPENBLAS_NUM_THREADS": "1",
                },
            )
            children.append(p)
            stack.callback(stop, p)
            os.environ[name.upper() + "_URL"] = url
            with httpx.Client(trust_env=False, timeout=2) as c:
                for _ in range(120):
                    if p.poll() is not None:
                        raise RuntimeError("Failed to start " + name)
                    try:
                        if c.get(url + f"/api/{name}/health").is_success:
                            break
                    except httpx.HTTPError:
                        pass
                    time.sleep(0.2)
                else:
                    raise TimeoutError(name)
        from gateway import app
        from fastapi.testclient import TestClient

        with TestClient(app) as c:
            print(c.get("/api/health").json())
            r = c.get("/api/da2/info")
            assert r.status_code == 200, r.text[:100]
            data = [
                {"x": [6.3, 3.3, 6, 2.5]},
                {"x": r.json()["cases"][0]["x"]},
                {"station": 3, "hour": 74, "value": 80},
                {"id": 1, "limit": 5},
            ]
            for i, payload in enumerate(data, 1):
                r = c.post(f"/api/da{i}/predict", json=payload)
                assert r.is_success, r.text[:110]
                print(i, r.text[:110])
            stop(children[1])
            assert c.get("/api/da2/info").status_code == 503
            for i in (1, 3, 4):
                assert c.get(f"/api/da{i}/info").status_code == 200
            print("OK. Failure in DA2 did not interrupt DA1, DA3 or DA4.")


if __name__ == "__main__":
    main()
