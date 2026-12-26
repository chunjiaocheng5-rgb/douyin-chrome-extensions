function classify(seconds, desc) {
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 300 || !desc)
    return "";
  if (
    /直播间|购物车|推广|广告|团购|带货|引流|加微信|荐股|抽奖|领券|私信领取|血腥|色情|自杀|仇恨|网暴|辱骂|造谣/.test(
      desc,
    )
  )
    return "";
  if (
    /科普|科学实验|科学原理|物理实验|天文知识|冷知识|科学揭秘|知识讲解|生物知识|趣味科学|科学小知识/.test(
      desc,
    )
  )
    return "科普";
  if (
    /发人深省|深度思考|引人深思|值得深思|社会观察|人生感悟|哲学思考|批判性思维|人生哲理|思维误区|认知偏差|深度好文/.test(
      desc,
    )
  )
    return "思考";
  if (
    /搞笑|喜剧|笑死|爆笑|幽默|沙雕|段子|搞怪|搞笑日常|脱口秀|笑料|欢乐小品/.test(
      desc,
    )
  )
    return "搞笑";
  return "";
}
function recordKey(vid, person) {
  return vid + "_" + JSON.stringify(person);
}
function recipientsFor(c, history, people) {
  if (!c?.kind) return [];
  return people
    .map((_, i) => i)
    .filter((i) => !history[recordKey(c.vid, people[i])]);
}
