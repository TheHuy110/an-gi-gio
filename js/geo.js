// Tìm vùng chứa tọa độ (ray casting; lỗ trong đa giác tự được loại trừ).
export function shapeAt(shapes, lat, lng) {
  const crosses = (ring) => ring.reduce((inside, [x1, y1], i) => {
    const [x2, y2] = ring.at(i - 1);
    return (y1 > lat) !== (y2 > lat) && lng < x1 + ((lat - y1) * (x2 - x1)) / (y2 - y1) ? !inside : inside;
  }, false);
  const hit = shapes.find(([, polygons]) => polygons.some((rings) => rings.reduce((inside, r) => inside !== crosses(r), false)));
  return hit ? hit[0] : '';
}

// Khung bao của các điểm [lng, lat], trả về theo dạng Leaflet [[nam, tây], [bắc, đông]].
export function boundsOf(points) {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  return [[Math.min(...ys), Math.min(...xs)], [Math.max(...ys), Math.max(...xs)]];
}
