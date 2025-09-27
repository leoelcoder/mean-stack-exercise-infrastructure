import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as ecr from 'aws-cdk-lib/aws-ecr';
import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2';
import { NetworkStack } from './network-stack';
import { WispokCluster } from './constructs/ecs-cluster';
import { WispokEcsService } from './constructs/ecs-service';
import { WispokEcsServiceAlB } from './constructs/ecs-service-alb';
import { WispokEcrRepositories } from './constructs/ecr-repositories';
import { WispokEcsTargetGroup } from './constructs/ecs-service-target-group';

interface ClusterStackProps extends cdk.StackProps {
    networkStack: NetworkStack;
}

export class AppStack extends cdk.Stack {
    constructor(scope: Construct, id: string, props: ClusterStackProps) {
        super(scope, id, props);

        const { networkStack } = props;

        const wispokCluster = new WispokCluster(this, 'EcsCluster', {
            vpc: networkStack.vpc,
            name: 'mean-exercise-cluster',
            cloudMapNamespace: 'mean-exercise.local'
        });

        const ecrRepositories = new WispokEcrRepositories(this, 'EcrRepositories', {
            appName: 'mean-exercise'
        });

        const mongoService = new WispokEcsService(this, 'mongo', {
            cluster: wispokCluster.cluster,
            name: 'mean-exercise-mongo',
            image: 'public.ecr.aws/docker/library/mongo:4.4',
            containerName: 'mongo-db',
            port: 27017,
            subnets: networkStack.isolatedDbSubnets,
            localDns: 'mongodb',
            secretName: 'prod/mongodb',
            secretVarNames: [
                'MONGO_INITDB_ROOT_USERNAME',
                'MONGO_INITDB_ROOT_PASSWORD'
            ],
            taskCount: 1
        });

        const backendService = new WispokEcsService(this, 'backend', {
            cluster: wispokCluster.cluster,
            name: 'mean-exercise-backend',
            image: this.getEcrImageUri(ecrRepositories.backendRepo),
            containerName: 'backend',
            subnets: networkStack.privateBackendSubnets,
            port: 3000,
            localDns: "api",
            env: {
                NODE_ENV: 'production',
            },
            secretName: 'prod/mongodb',
            secretVarNames: [
                'MONGO_INITDB_ROOT_USERNAME',
                'MONGO_INITDB_ROOT_PASSWORD',
                'MONGO_INITDB_URL',
                'MONGO_INITDB_PORT'

            ]
        });

        const frotendService = new WispokEcsService(this, 'frontend', {
            cluster: wispokCluster.cluster,
            name: 'mean-exercise-frontend',
            image: this.getEcrImageUri(ecrRepositories.frontendRepo),
            containerName: 'frontend',
            subnets: networkStack.privateFrotendSubnets,
            port: 80,
            env: {
                API_URL: 'https://api.mean-exercise.local:3000/api',
                NODE_ENV: 'production',
            }
        });

        const alb = new WispokEcsServiceAlB (this, 'frontend-alb', {
            vpc: networkStack.vpc, 
            subnets: networkStack.publicSubnets,
            service: frotendService.fargateService,
            domain: "wispok-mean-exercise.lat",
            public: true,
            targetPort: 80,
            container_name: 'frontend',
            subdomain: 'www',
            hostedzoneId: 'Z08310852G6PFBS5V9NH5',
            hostedzoneName: "wispok-mean-exercise.lat",
            certificateArn: "arn:aws:acm:us-east-1:875067222131:certificate/9ebf5e16-7492-406c-a970-5c6e234231a7"
        });        
    
        this.configureSecurityGroups(frotendService.fargateService, backendService.fargateService, mongoService.fargateService, alb.alb);
    }

    private getEcrImageUri(repo: ecr.IRepository, tag: string = 'latest'): string {
        return `${repo.repositoryUri}:${tag}`;
    }


    private configureSecurityGroups( frontendService: ecs.FargateService, backendService: ecs.FargateService, mongoService: ecs.FargateService,  alb: elbv2.ApplicationLoadBalancer) {
        const albSecurityGroup = alb.connections.securityGroups[0];
        albSecurityGroup.addIngressRule(
            ec2.Peer.anyIpv4(),
            ec2.Port.tcp(80),
            'Allow HTTP from internet'
        );
        albSecurityGroup.addIngressRule(
            ec2.Peer.anyIpv4(),
            ec2.Port.tcp(443),
            'Allow HTTPS from internet'
        );

        const frontendSecurityGroup = frontendService.connections.securityGroups[0];
        frontendSecurityGroup.addIngressRule(
            albSecurityGroup,
            ec2.Port.tcp(80),
            'Allow traffic from ALB'
        );

        const backendSecurityGroup = backendService.connections.securityGroups[0];
        backendSecurityGroup.addIngressRule(
            frontendSecurityGroup,
            ec2.Port.tcp(3000),
            'Allow traffic from frontend'
        );

        const mongoSecurityGroup = mongoService.connections.securityGroups[0];
        mongoSecurityGroup.addIngressRule(
            backendSecurityGroup,
            ec2.Port.tcp(27017),
            'Allow traffic from backend'
        );
    }
}