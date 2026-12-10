// Middleware gioi han luu luong theo IP (mac dinh 60 yeu cau / 60 giay / IP - QAS-6, NFR-04).
// Dem trong bo nho, phu hop kien truc 1 tien trinh Monolith tren Render.
const taoGioiHan = ({
  toiDa = Number(process.env.API_RATE_LIMIT_MAX) || 60,
  cuaSoMs = Number(process.env.API_RATE_LIMIT_WINDOW_MS) || 60 * 1000,
  boQua = () => false
} = {}) => {
  const dem = new Map(); // ip -> { so, hetHan }

  const donDep = (bay) => {
    if (dem.size <= 2000) return;
    for (const [k, v] of dem) {
      if (v.hetHan <= bay) dem.delete(k);
    }
  };

  const middleware = (req, res, next) => {
    if (boQua(req)) return next();

    const bay = Date.now();
    const ip = req.ip || req.socket?.remoteAddress || 'khong-ro';
    let muc = dem.get(ip);

    if (!muc || muc.hetHan <= bay) {
      muc = { so: 0, hetHan: bay + cuaSoMs };
      dem.set(ip, muc);
      donDep(bay);
    }

    muc.so += 1;
    const conLai = Math.max(0, toiDa - muc.so);
    res.setHeader('X-RateLimit-Limit', String(toiDa));
    res.setHeader('X-RateLimit-Remaining', String(conLai));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(muc.hetHan / 1000)));

    if (muc.so > toiDa) {
      const doiGiay = Math.max(1, Math.ceil((muc.hetHan - bay) / 1000));
      res.setHeader('Retry-After', String(doiGiay));
      return res.status(429).json({
        error: `Quá nhiều yêu cầu từ địa chỉ này, vui lòng thử lại sau ${doiGiay} giây`,
        code: 'RATE_LIMIT_EXCEEDED'
      });
    }

    return next();
  };

  middleware.datLai = () => dem.clear();
  return middleware;
};

module.exports = { taoGioiHan };
