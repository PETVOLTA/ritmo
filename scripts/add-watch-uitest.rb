# Só para o teste no simulador (workflow "Relógio"): robô que grava um treino no app do relógio.
require 'xcodeproj'
require 'fileutils'
raiz = File.expand_path('..', __dir__)
projeto = Xcodeproj::Project.open(Dir[File.join(raiz, 'ios/*.xcodeproj')].first)
app = projeto.targets.find { |t| t.name == 'FlowritmoWatch' }
FileUtils.cp_r(File.join(raiz, 'ios-watch-teste'), File.join(raiz, 'ios/RoboWatch'))
t = projeto.new_target(:ui_test_bundle, 'RoboWatch', :watchos, '10.0', nil, :swift)
g = projeto.main_group.new_group('RoboWatch', 'RoboWatch')
%w[Planos Cross].each { |f| FileUtils.cp(File.join(raiz, "ios-watch/#{f}.swift"), File.join(raiz, "ios/RoboWatch/#{f}.swift")) }
t.add_file_references(%w[GravarTreino.swift GuiaTeste.swift CrossTeste.swift CrossCasos.swift Planos.swift Cross.swift].map { |f| g.new_file(f) })
t.add_dependency(app)
t.build_configurations.each do |c|
  c.build_settings.merge!('PRODUCT_NAME' => 'RoboWatch', 'PRODUCT_BUNDLE_IDENTIFIER' => 'com.flowritmo.app.robo', 'GENERATE_INFOPLIST_FILE' => 'YES',
                          'TEST_TARGET_NAME' => 'FlowritmoWatch', 'SDKROOT' => 'watchos', 'TARGETED_DEVICE_FAMILY' => '4', 'SWIFT_VERSION' => '5.0',
                          'SUPPORTED_PLATFORMS' => 'watchos watchsimulator', 'WATCHOS_DEPLOYMENT_TARGET' => '10.0')
end
projeto.save
s = Xcodeproj::XCScheme.new
s.add_build_target(app)
s.add_test_target(t)
s.set_launch_target(app)
s.save_as(projeto.path, 'Robo', true)
