(function () {
  var P = {
    edit: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',
    del: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/>',
    pay: '<circle cx="12" cy="12" r="10"/><path d="M8 12h8"/><path d="M12 8v8"/>'
  };
  function btn(cls, attr, key, label) {
    return '<button type="button" class="ab ' + cls + '" ' + attr + ' aria-label="' + label + '" title="' + label + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + P[key] + '</svg><span>' + label + '</span></button>';
  }
  window.rowActions = function (kind, id, extra) {
    var pay = '';
    var m = extra ? /data-pay="([^"]+)"/.exec(extra) : null;
    if (m) pay = btn('pay', 'data-pay="' + m[1] + '"', 'pay', 'Abonar');
    return '<div class="acts">' + pay + btn('edit', 'data-edit="' + kind + ':' + id + '"', 'edit', 'Editar') + btn('del', 'data-del="' + kind + ':' + id + '"', 'del', 'Eliminar') + '</div>';
  };
})();
