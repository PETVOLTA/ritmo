import { BaseApp } from '@zeppos/zml/base-app'

const app = { globalData: {}, onCreate() {}, onDestroy() {} }
let base = app
try {
  base = BaseApp(Object.assign({}, app))
  // sem a parte de internet a página ainda tem que abrir
  const criar = base.onCreate
  base.onCreate = function (...a) {
    try {
      return criar && criar.apply(this, a)
    } catch (e) {
      console.log('flowritmo app', String(e))
    }
  }
} catch (e) {
  base = app
}
App(base)
