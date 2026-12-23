Pod::Spec.new do |s|
  s.name           = 'Relogio'
  s.version        = '1.0.0'
  s.summary        = 'Manda os treinos montados para o FLOWRITMO do Apple Watch'
  s.description    = s.summary
  s.license        = 'MIT'
  s.author         = 'FLOWRITMO'
  s.homepage       = 'https://github.com/PETVOLTA/ritmo'
  s.platforms      = { :ios => '16.4' }
  s.source         = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'WatchConnectivity'
  s.swift_version  = '5.9'
  s.source_files   = '**/*.swift'
end
