import psutil, time, sys
p = psutil.Process(int(sys.argv[1]))
try:
    print("pid", p.pid, "name", p.name(), "status", p.status(), "cmd", " ".join(p.cmdline())[:160])
    ct = p.cpu_times()
    print("cpu user+sys", round(ct.user + ct.system, 1), "create_time", time.ctime(p.create_time()))
    for c in p.children(recursive=True):
        ct = c.cpu_times()
        print("  child", c.pid, c.name(), round(ct.user + ct.system, 1), " ".join(c.cmdline())[:120])
except Exception as e:
    print("err", e)
