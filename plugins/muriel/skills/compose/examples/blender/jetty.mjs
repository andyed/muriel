// SPDX-License-Identifier: MIT
// A self-contained geometry fixture. One box per pile becomes one instanced row.
// The byte comparison measures only the two authored layout records.
export default function jetty({ THREE: T }) {
  function revision(label, count, pitch, batch) {
    const layout = { count, pitch, batch };
    const model = new T.Group();
    const deck = new T.Mesh(new T.BoxGeometry(2, .35, 10),
      new T.MeshStandardMaterial({ color: 0xf5e0ba }));
    deck.position.y = 2;
    model.add(deck);
    const pile = new T.BoxGeometry(.28, 2.3, .28);
    const paint = new T.MeshStandardMaterial({ color: 0x405261 });
    const row = new T.InstancedMesh(pile, paint, count*2);
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < 2; j++) {
        const p = [(j-.5)*1.5, .8, (i-(count-1)/2)*pitch];
        if (batch) row.setMatrixAt(2*i+j, new T.Matrix4().makeTranslation(...p));
        else {
          const post = new T.Mesh(pile, paint);
          post.position.set(...p);
          model.add(post);
        }
      }
    }
    if (batch) model.add(row);
    return { label, model, files: { 'layout.json': Buffer.from(JSON.stringify(layout)) } };
  }
  const keys = [[10,4,8],[9,2,0],[5,6,-9]].map(eye => ({ eye, target:[0,1,0], fov:42 }));
  return {
    title: 'Test jetty',
    before: revision('Before · individual posts', 3, 4, false),
    after: revision('After · instanced posts', 5, 2, true),
    studio: { floor: { y: 0, size: 500, color: 0x31778b } },
    views: [{id:'end',name:'End',...keys[0]}, {id:'side',name:'Side',...keys[1]}],
    flight: { keys, width: 960, height: 540, fps: 24, seconds: 4 },
  };
}
